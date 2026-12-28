import type {
  ExpressionSpecification,
  LayerSpecification,
  SourceSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import type { Colour } from "./estimate";

/** What the map shows when nobody chose another one in Settings. */
export const USUAL_MAP = "https://tiles.openfreemap.org/planet";
/** From this zoom level on, the outline that comes with the app is too coarse. */
export const DETAIL = 5;
const FONT = ["Geist Medium", "Geist"];

type Look = Record<
  | "sea"
  | "land"
  | "coast"
  | "border"
  | "road"
  | "river"
  | "urban"
  | "town"
  | "ground"
  | "raised"
  | "ink"
  | "muted"
  | "on"
  | "warn"
  | "offline"
  | "quiet",
  string
> & { ramp: Colour[] };

/** The map of docs/design-brief.md. The rest of the page has the same colours in theme.css. */
export const LOOKS: Record<"night" | "day", Look> = {
  night: {
    sea: "#0b1014",
    land: "#232e35",
    coast: "#41515b",
    border: "#3a4851",
    road: "#3d4c56",
    river: "#3f7d93",
    urban: "#2e3b43",
    town: "#c3d0d6",
    ground: "#0b1014",
    raised: "#151d23",
    ink: "#f7fafb",
    muted: "#c3d0d6",
    on: "#5fd0e6",
    warn: "#ffcf70",
    offline: "#ff9eae",
    quiet: "#8398a3",
    ramp: [
      [29, 102, 128],
      [46, 165, 197],
      [134, 228, 244],
      [255, 255, 255],
    ],
  },
  day: {
    sea: "#dbe7eb",
    land: "#ffffff",
    coast: "#b3c5cb",
    border: "#ccd8dc",
    road: "#dfe6e8",
    river: "#9cc6d4",
    urban: "#eef2f2",
    town: "#526b76",
    ground: "#f5f7f7",
    raised: "#ffffff",
    ink: "#12303c",
    muted: "#526b76",
    on: "#2f8b9b",
    warn: "#8a5a12",
    offline: "#a8405a",
    quiet: "#788f98",
    ramp: [
      [207, 230, 236],
      [125, 188, 203],
      [43, 131, 154],
      [0, 50, 69],
    ],
  },
};
/** What counts from nothing starts clear: no rain has no colour. */
export const rampOf = ({ ramp }: Look, fromNothing: boolean): Colour[] =>
  fromNothing
    ? [[...ramp[0], 0], ...ramp.map((colour) => [...colour, 1])]
    : ramp;

/** An address with {z} in it is where the pieces are. Others say it themselves. */
export const backgroundFrom = (address?: string | null): SourceSpecification =>
  address?.includes("{z}")
    ? { type: "vector", tiles: [address], maxzoom: 14 }
    : { type: "vector", url: address || USUAL_MAP };

const is = (name: string, ...values: string[]): ExpressionSpecification => [
  "in",
  ["get", name],
  ["literal", values],
];
const state = (
  online: string,
  attention: string,
  offline: string,
  never: string,
): ExpressionSpecification => [
  "match",
  ["get", "state"],
  "online",
  online,
  "attention",
  attention,
  "offline",
  offline,
  never,
];
/** On top of the others, and named first. */
const urgent: ExpressionSpecification = [
  "match",
  ["get", "state"],
  "offline",
  2,
  "attention",
  1,
  0,
];
const CHOSEN: ExpressionSpecification = ["==", ["get", "chosen"], true];
const SITE: ExpressionSpecification = ["==", ["get", "kind"], "site"];
const DEVICE: ExpressionSpecification = ["==", ["get", "kind"], "device"];

/** The two parts of a label, in the colours of the pill behind it. */
const words = (first: string, second: string): ExpressionSpecification => [
  "format",
  ["get", "name"],
  { "text-color": first },
  [
    "case",
    ["==", ["get", "value"], ""],
    "",
    ["concat", "  ", ["get", "value"]],
  ],
  { "text-color": second },
];
const label = (
  text: ExpressionSpecification,
  pill: string,
  size: number,
): SymbolLayerSpecification["layout"] => ({
  "text-field": text,
  "text-font": FONT,
  "text-size": size,
  "text-max-width": 40,
  "text-variable-anchor": ["left", "right", "top", "bottom"],
  "text-radial-offset": 1.3,
  "text-justify": "auto",
  "text-padding": 4,
  "icon-image": pill,
  "icon-text-fit": "both",
  "icon-text-fit-padding": [4, 8, 4, 8],
  "text-optional": false,
  "icon-optional": false,
});

/**
 * Every layer of the map, from the bottom up. `live` says whether the detailed
 * map answers. Until then, and further out, the outline of the app is there.
 */
export const layersFor = (
  look: Look,
  live: boolean,
  language: string,
): LayerSpecification[] => {
  const outline = live ? { maxzoom: DETAIL } : {};
  const from = "map" as const;
  const name: ExpressionSpecification = [
    "coalesce",
    ["get", `name:${language}`],
    ["get", "name:latin"],
    ["get", "name"],
  ];
  const places = (
    id: string,
    classes: string[],
    size: number,
    minzoom: number,
    maxzoom = 24,
  ): LayerSpecification => ({
    id,
    type: "symbol",
    source: from,
    "source-layer": "place",
    minzoom,
    maxzoom,
    filter: is("class", ...classes),
    layout: {
      "text-field": name,
      "text-font": FONT,
      "text-size": size,
      "text-max-width": 8,
      "text-padding": 12,
      "symbol-sort-key": ["coalesce", ["get", "rank"], 20],
    },
    paint: {
      "text-color": look.town,
      "text-opacity": 0.75,
      "text-halo-color": look.land,
      "text-halo-width": 1.2,
    },
  });

  return [
    {
      id: "sea",
      type: "background",
      paint: {
        // The detailed map only draws water, so there everything else is land.
        "background-color": live
          ? ["step", ["zoom"], look.sea, DETAIL, look.land]
          : look.sea,
      },
    },
    {
      id: "land",
      type: "fill",
      source: "land",
      ...outline,
      paint: { "fill-color": look.land },
    },
    {
      id: "towns",
      type: "fill",
      source: from,
      "source-layer": "landuse",
      minzoom: DETAIL,
      filter: is("class", "residential", "commercial", "industrial"),
      paint: { "fill-color": look.urban },
    },
    {
      id: "water",
      type: "fill",
      source: from,
      "source-layer": "water",
      minzoom: DETAIL,
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: { "fill-color": look.sea, "fill-outline-color": look.coast },
    },
    {
      id: "rivers",
      type: "line",
      source: from,
      "source-layer": "waterway",
      minzoom: DETAIL,
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: {
        "line-color": look.river,
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 14, 2],
      },
    },
    {
      id: "estimate",
      type: "raster",
      source: "estimate",
      paint: { "raster-fade-duration": 0, "raster-opacity": 0.9 },
    },
    {
      id: "small roads",
      type: "line",
      source: from,
      "source-layer": "transportation",
      minzoom: 11,
      filter: is("class", "secondary", "tertiary", "minor"),
      paint: {
        "line-color": look.road,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 16, 4],
      },
    },
    {
      id: "roads",
      type: "line",
      source: from,
      "source-layer": "transportation",
      minzoom: DETAIL,
      filter: is("class", "motorway", "trunk", "primary"),
      paint: {
        "line-color": look.road,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          5,
          0.6,
          12,
          2,
          16,
          6,
        ],
      },
    },
    {
      id: "borders",
      type: "line",
      source: from,
      "source-layer": "boundary",
      minzoom: DETAIL,
      filter: [
        "all",
        ["<=", ["get", "admin_level"], 2],
        ["!=", ["get", "maritime"], 1],
        ["!=", ["get", "disputed"], 1],
      ],
      paint: { "line-color": look.coast, "line-width": 1 },
    },
    {
      id: "disputed borders",
      type: "line",
      source: from,
      "source-layer": "boundary",
      minzoom: DETAIL,
      filter: [
        "all",
        ["<=", ["get", "admin_level"], 2],
        ["!=", ["get", "maritime"], 1],
        ["==", ["get", "disputed"], 1],
      ],
      paint: {
        "line-color": look.coast,
        "line-width": 1,
        "line-dasharray": [3, 3],
      },
    },
    {
      id: "outlines",
      type: "line",
      source: "outlines",
      ...outline,
      paint: {
        "line-color": [
          "match",
          ["get", "kind"],
          "coast",
          look.coast,
          look.border,
        ],
        "line-width": 1,
      },
    },
    places("villages", ["village", "suburb", "hamlet"], 12, 11),
    places("town names", ["town"], 12, 8),
    places("cities", ["city"], 13, DETAIL),
    places("countries", ["country"], 13, DETAIL, 7),
    {
      id: "rings",
      type: "circle",
      source: "marks",
      filter: ["all", DEVICE, CHOSEN],
      paint: { "circle-radius": 11, "circle-color": look.ink },
    },
    {
      id: "devices",
      type: "circle",
      source: "marks",
      filter: DEVICE,
      layout: {
        "circle-sort-key": urgent,
      },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 4, 9, 6],
        "circle-color": state(look.on, look.warn, look.offline, look.raised),
        "circle-stroke-width": 2,
        "circle-stroke-color": state(look.raised, look.raised, look.raised, look.quiet),
      },
    },
    {
      id: "sites",
      type: "circle",
      source: "marks",
      filter: SITE,
      paint: {
        "circle-radius": 6,
        "circle-color": look.ink,
        "circle-stroke-width": 2,
        "circle-stroke-color": look.ground,
      },
    },
    {
      id: "device names",
      type: "symbol",
      source: "marks",
      filter: ["all", DEVICE, ["!", CHOSEN]],
      layout: {
        ...label(
          [
            "case",
            ["==", ["get", "state"], "offline"],
            words(look.offline, look.offline),
            ["==", ["get", "state"], "attention"],
            words(look.warn, look.warn),
            words(look.ink, look.muted),
          ],
          "pill",
          13,
        ),
        "symbol-sort-key": ["-", 0, urgent],
      },
    },
    {
      id: "site names",
      type: "symbol",
      source: "marks",
      filter: SITE,
      layout: {
        ...label(
          [
            "case",
            ["==", ["get", "state"], "attention"],
            words(look.ink, look.warn),
            words(look.ink, look.offline),
          ],
          "pill",
          14,
        ),
        "symbol-sort-key": ["-", 0, urgent],
      },
    },
    {
      id: "chosen name",
      type: "symbol",
      source: "marks",
      filter: ["all", DEVICE, CHOSEN],
      layout: {
        ...label(words(look.ground, look.ground), "chosen pill", 13),
        "text-allow-overlap": true,
        "icon-allow-overlap": true,
      },
    },
    {
      // Nothing to see. It keeps the labels from covering another dot, because
      // the map only moves words out of the way of other words and pictures.
      id: "dots",
      type: "symbol",
      source: "marks",
      layout: {
        "icon-image": "dot",
        "icon-allow-overlap": true,
        "icon-padding": 0,
      },
    },
  ];
};
