import {
  AttributionControl,
  LngLat,
  Map as MapLibre,
  type CanvasSource,
  type GeoJSONSource,
  type PaddingOptions,
  type VectorTileSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { HighlightDisplay } from "../api/ellipsies/types";
import { estimate } from "./estimate";
import { bordersOf, landOf, type Packed } from "./outline";
import packed from "./outline.json";
import { backgroundFrom, layersFor, LOOKS, rampOf } from "./style";
import { beside, type Box } from "./view";
import type { State } from "./replay";

export type Mark = {
  id: string;
  kind: "site" | "device";
  name: string;
  /** Behind the name: a reading, or what is wrong. */
  value: string;
  state: State;
  chosen: boolean;
  lat: number;
  lng: number;
};
export type Layer = {
  show: HighlightDisplay;
  range: [number, number];
  /** What the devices measured, and how far around them that says something. */
  measured: { lat: number; lng: number; value: number; reach: number }[];
};
type Options = {
  container: HTMLElement;
  source?: string | null;
  night: boolean;
  language: string;
  words: Record<string, string>;
  onpick: (marks: Pick<Mark, "id" | "kind">[]) => void;
  onzoom: (zoom: number) => void;
};

/** Marks that can be clicked, the ones on top first. */
const MARKS = ["chosen name", "devices", "sites", "device names", "site names"];
const PICTURE = { width: 180, height: 110 };
/** One device far away is still a spot of this many pixels. */
const SPOT = 16;
/** The picture is a bit larger than the map, for when it moves. */
const AROUND = 0.35;
const SLACK = 12;
const [FURTHEST, CLOSEST] = [-1, 18];

/** The map of the Fleet page. It knows places and colours, and nothing about the page. */
export class WorldMap {
  private readonly map: MapLibre;
  private readonly picture = document.createElement("canvas");
  private readonly options: Options;
  private live = false;
  private ready = false;
  private marks: Mark[] = [];
  private layer?: Layer;

  public constructor(options: Options) {
    this.options = options;
    Object.assign(this.picture, PICTURE);
    const empty = { type: "FeatureCollection" as const, features: [] };
    this.map = new MapLibre({
      container: options.container,
      style: {
        version: 8,
        sources: {
          land: { type: "geojson", data: landOf(packed as Packed) },
          outlines: { type: "geojson", data: bordersOf(packed as Packed) },
          map: backgroundFrom(options.source),
          marks: { type: "geojson", data: empty },
        },
        layers: [],
      },
      center: [0, 20],
      zoom: 1,
      minZoom: FURTHEST,
      maxZoom: CLOSEST,
      // The usual limit keeps the poles outside. A whole fleet between two
      // panels needs more room than that, and beyond the poles is only sea.
      transformConstrain: ({ lng, lat }, zoom) => ({
        center: new LngLat(lng, Math.max(-75, Math.min(75, lat))),
        zoom: Math.max(FURTHEST, Math.min(CLOSEST, zoom)),
      }),
      attributionControl: false,
      // A label with a new number would fade in again at each step.
      fadeDuration: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      locale: options.words,
    });
    this.map.touchZoomRotate.disableRotation();
    this.map.keyboard.disableRotation();
    this.map.addControl(new AttributionControl({ compact: false }));
    this.map.once("style.load", this.start);
  }

  private get look() {
    return LOOKS[this.options.night ? "night" : "day"];
  }
  private get layers() {
    return layersFor(this.look, this.live, this.options.language);
  }

  private start = () => {
    const { map, options } = this;
    map.addSource("estimate", {
      type: "canvas",
      canvas: this.picture,
      animate: false,
      coordinates: [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ],
    });
    this.drawPills();
    map.addImage("dot", this.dot);
    for (const layer of this.layers) map.addLayer(layer);
    this.ready = true;
    this.show(this.marks);
    this.paint(this.layer);

    map.on("moveend", () => this.paint(this.layer));
    map.on("zoom", () => options.onzoom(map.getZoom()));
    map.on("click", ({ point }) => {
      const near = 6;
      const found = map.queryRenderedFeatures(
        [
          [point.x - near, point.y - near],
          [point.x + near, point.y + near],
        ],
        { layers: MARKS },
      );
      const marks = found.map(({ properties: { id, kind } }) => ({ id, kind }));
      if (marks.length) options.onpick(marks);
    });
    for (const layer of MARKS) {
      map.on("mouseenter", layer, () => this.point(true));
      map.on("mouseleave", layer, () => this.point(false));
    }
    // One piece of the detailed map is proof enough that it answers.
    map.on("sourcedata", ({ sourceId, tile }) => {
      if (!this.live && sourceId === "map" && tile?.state === "loaded") {
        this.live = true;
        this.redraw();
      }
    });
    map.on("error", ({ error }) => {
      // Without the detailed map the outline stays, so nobody is stuck.
      console.warn("The map:", error?.message ?? error);
    });
    options.onzoom(map.getZoom());
  };

  private point(over: boolean) {
    this.map.getCanvas().style.cursor = over ? "pointer" : "";
  }

  /** The background of a label. Its middle stretches with the text. */
  private drawPills() {
    const size = 40;
    for (const [name, colour] of [
      ["pill", this.look.raised],
      ["chosen pill", this.look.ink],
    ]) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const pen = canvas.getContext("2d")!;
      pen.fillStyle = colour;
      pen.beginPath();
      pen.roundRect(0, 0, size, size, 12);
      pen.fill();
      const image = pen.getImageData(0, 0, size, size);
      if (this.map.hasImage(name)) this.map.updateImage(name, image);
      else
        this.map.addImage(name, image, {
          pixelRatio: 2,
          stretchX: [[14, 26]],
          stretchY: [[14, 26]],
          content: [0, 0, size, size],
        });
    }
  }

  private readonly dot = {
    width: 12,
    height: 12,
    data: new Uint8Array(12 * 12 * 4),
  };

  /** Gives the layers the colours and the language of now. */
  private redraw() {
    if (!this.ready) return;
    const { map } = this;
    this.drawPills();
    for (const layer of this.layers) {
      const { id, minzoom = 0, maxzoom = 24 } = layer;
      map.setLayerZoomRange(id, minzoom, maxzoom);
      for (const [key, value] of Object.entries(layer.paint ?? {}))
        map.setPaintProperty(id, key as any, value);
      for (const [key, value] of Object.entries(layer.layout ?? {}))
        map.setLayoutProperty(id, key as any, value);
    }
    this.paint(this.layer);
  }

  public dress(night: boolean, language: string) {
    const { options } = this;
    if (options.night === night && options.language === language) return;
    Object.assign(options, { night, language });
    this.redraw();
  }

  public show(marks: Mark[]) {
    this.marks = marks;
    if (!this.ready) return;
    this.map.getSource<GeoJSONSource>("marks")!.setData({
      type: "FeatureCollection",
      features: marks.map(({ lat, lng, ...properties }) => ({
        type: "Feature",
        properties,
        geometry: { type: "Point", coordinates: [lng, lat] },
      })),
    });
  }

  public paint(layer?: Layer) {
    this.layer = layer;
    if (!this.ready) return;
    const source = this.map.getSource<CanvasSource>("estimate")!;
    this.map.setLayoutProperty(
      "estimate",
      "visibility",
      layer ? "visible" : "none",
    );
    if (!layer) return;
    const box = this.surroundings();
    const least = (SPOT * 360) / (512 * 2 ** this.map.getZoom());
    const pixels = estimate(
      layer.measured.map((one) => ({
        ...one,
        reach: Math.max(one.reach, least),
      })),
      box,
      PICTURE,
      layer.range,
      rampOf(this.look, layer.show === "bar"),
    );
    this.picture
      .getContext("2d")!
      .putImageData(new ImageData(pixels, PICTURE.width), 0, 0);
    const [west, south, east, north] = box;
    source.setCoordinates([
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ]);
    // This is how it takes over one new picture.
    source.play?.();
    source.pause?.();
  }

  /** What is on the screen and a bit around it. */
  private surroundings(): Box {
    const bounds = this.map.getBounds();
    const [west, east] = [bounds.getWest(), bounds.getEast()];
    const [south, north] = [bounds.getSouth(), bounds.getNorth()];
    const wide = Math.min(360, (east - west) * (1 + 2 * AROUND));
    const middle = beside((west + east) / 2, 0);
    const more = (north - south) * AROUND;
    return [
      middle - wide / 2,
      Math.max(-85, south - more),
      middle + wide / 2,
      Math.min(85, north + more),
    ];
  }

  public fly(
    [west, south, east, north]: Box,
    padding: PaddingOptions,
    jump = false,
  ) {
    this.map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding, maxZoom: 12, animate: !jump, speed: 1.6, maxDuration: 2600 },
    );
  }
  /**
   * Moves only when a place is outside of the part that nothing covers, and
   * not while the map is on its way somewhere.
   */
  public nudge(
    { lat, lng }: { lat: number; lng: number },
    padding: PaddingOptions,
  ) {
    const { map } = this;
    if (map.isMoving()) return;
    const at = map.project([beside(lng, map.getCenter().lng), lat]);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const { left = 0, right = 0, top = 0, bottom = 0 } = padding;
    // The outermost device of a site lies exactly on the edge of that part.
    const inside =
      at.x > left - SLACK &&
      at.x < width - right + SLACK &&
      at.y > top - SLACK &&
      at.y < height - bottom + SLACK;
    if (inside) return;
    map.easeTo({
      center: [beside(lng, map.getCenter().lng), lat],
      offset: [(left - right) / 2, (top - bottom) / 2],
    });
  }
  public zoomBy(levels: number) {
    this.map.easeTo({ zoom: this.map.getZoom() + levels });
  }

  /** Tries the detailed map again, after there was no network. */
  public retry() {
    if (this.live || !this.ready) return;
    const from = backgroundFrom(this.options.source) as {
      url?: string;
      tiles?: string[];
    };
    const source = this.map.getSource<VectorTileSource>("map");
    if (from.url) source?.setUrl(from.url);
    else source?.setTiles(from.tiles!);
  }
  public resize() {
    this.map.resize();
  }
  public remove() {
    this.map.remove();
  }
}
