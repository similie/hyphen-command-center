import {
  DeviceModel,
  HighlightModel,
  LocalSocket,
  SiteModel,
  type IDevice,
  type IHighlight,
  type ISite,
  type LatestReading,
  type Measured,
  type ProblemKind,
  type Replay,
  type WeekStreamCount,
} from "$lib/api";
import { rangeOf } from "$lib/fleet-map/estimate";
import {
  count,
  headline,
  heardAt,
  isSending,
  stateAt,
  statesAt,
  STEPS,
  tally,
  type State,
} from "$lib/fleet-map/replay";
import { gathered, spreadOf } from "$lib/fleet-map/view";
import type { Layer, Mark } from "$lib/fleet-map/world-map";
import { onMap, readingsOf, type Reading } from "$lib/highlights";
import { contentOf, kindOf } from "$lib/messages";
import { Problems } from "$lib/open-problems.svelte";
import { isPlaced, middle } from "$lib/places";
import { needsLook, troublesAt } from "$lib/problems";
import { clock } from "$lib/stores/clock";
import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
import type { FireHoseEvent, SocketMessage } from "$lib/types";
import { fromStore } from "svelte/store";

const USUAL_MINUTES = 15;
const DAY = 24 * 60 * 60_000;
/** One step of the replay, in milliseconds. A day takes about 13 seconds. */
const TEMPO = 270;
/** Messages come in all the time. The page takes them over this often. */
const TOGETHER = 700;
const LAYER = "FLEET_LAYER";

const remembered = () => {
  try {
    return localStorage.getItem(LAYER) ?? "";
  } catch {
    return "";
  }
};

/** The whole fleet on one map, now or at a half hour of the last day. */
export class Fleet {
  public sites = $state.raw<ISite[]>([]);
  public latest = $state.raw<LatestReading[]>([]);
  public highlights = $state.raw<IHighlight[]>([]);
  public weeks = $state.raw<WeekStreamCount[]>([]);
  public replay = $state.raw<Replay<number>>();
  public replayFailed = $state(false);
  private measured = $state.raw<Record<string, Replay<Measured>>>({});

  /** Which half hour is shown. The last one is now. */
  public step = $state(STEPS);
  public playing = $state(false);
  private picked = $state(remembered());
  public zoom = $state(1);

  private readonly clock = fromStore(clock);
  private readonly profiles = fromStore(DeviceProfileStore);
  private readonly api = new DeviceModel();
  /** What stops devices from doing their job. */
  public readonly problems = new Problems();

  /** `address` is what the page was asked to show: a site, a device or neither. */
  public constructor(private readonly address: () => URLSearchParams) {}

  // ---------- what is shown
  public readonly devices = $derived.by(() =>
    this.latest.map(({ device }) => device),
  );
  public readonly started = $derived.by(() =>
    this.devices.some(({ lastTouched }) => lastTouched),
  );
  private readonly asked = $derived.by(() =>
    this.devices.find(({ id }) => id === this.address().get("device")),
  );
  public readonly site = $derived.by(() => {
    const id = this.asked ? this.asked.site : this.address().get("site");
    return this.sites.find((site) => site.id === id);
  });
  /** The devices that the headline and the panels are about. */
  public readonly scope = $derived.by(() =>
    this.site ? this.of(this.site) : this.devices,
  );
  public readonly chosen = $derived.by(
    () =>
      this.asked ??
      (this.site
        ? (this.scope.find(({ lastTouched }) => lastTouched) ?? this.scope[0])
        : undefined),
  );
  public readonly loose = $derived.by(() =>
    this.devices.filter(
      ({ site }) => !this.sites.some(({ id }) => id === site),
    ),
  );
  public of = (site: ISite) =>
    this.devices.filter((device) => device.site === site.id);

  // ---------- when
  public readonly isNow = $derived.by(() => this.step >= STEPS);
  public readonly at = $derived.by(() =>
    this.isNow || !this.replay
      ? this.clock.current
      : this.replay.moments[this.step],
  );
  private readonly limits = $derived.by(
    () =>
      new Map(this.profiles.current.map(({ id, offline }) => [id, offline])),
  );
  private minutes = ({ profile }: Pick<IDevice, "profile">) =>
    this.limits.get(profile as any) || USUAL_MINUTES;

  private troubledAt = (at?: number) => needsLook(this.problems.list, at);
  private readonly troubledNow = $derived.by(() => this.troubledAt());
  public readonly states = $derived.by(() =>
    statesAt(
      this.devices,
      this.replay,
      this.step,
      this.minutes,
      this.clock.current,
      this.troubledAt,
    ),
  );
  /** Why a device that sends needs a look, at the moment that the page shows. */
  public readonly troubles = $derived.by(() =>
    troublesAt(this.problems.list, this.isNow ? undefined : this.at),
  );
  public troubleOf = ({ id }: Pick<IDevice, "id">) =>
    this.troubles.find(({ device }) => device === String(id));
  public stateOf = ({ id }: Pick<IDevice, "id">): State =>
    this.states.get(String(id)) ?? "new";
  public stateNow = (device: IDevice) =>
    stateAt(
      heardAt(device, undefined, STEPS),
      this.clock.current,
      this.minutes(device),
      this.troubledNow.has(String(device.id)),
    );
  /** Of the whole fleet, also while the page shows another moment. */
  public readonly countNow = $derived.by(() => ({
    online: this.devices.filter((device) => isSending(this.stateNow(device)))
      .length,
    total: this.devices.length,
  }));
  public countsOf = (devices: IDevice[]) => count(devices.map(this.stateOf));
  public readonly headline = $derived.by(() =>
    headline({
      devices: this.scope,
      sites: this.sites,
      minutes: this.minutes,
      heard: (device) => heardAt(device, this.replay, this.step),
      at: this.at,
      needs: this.isNow ? this.troubledNow : this.troubledAt(this.at),
    }),
  );
  public readonly bars = $derived.by(() =>
    this.replay
      ? tally(
          this.scope,
          this.replay,
          this.minutes,
          this.clock.current,
          this.troubledAt,
        )
      : [],
  );

  // ---------- readings
  /** Working these out takes time, and a message that stays the same has the same. */
  private readonly known = new WeakMap<LatestReading, Reading[]>();
  private readingsNow(one: LatestReading) {
    const before = this.known.get(one);
    if (before) return before;
    const readings = readingsOf(one, this.highlights, one.message?.content);
    this.known.set(one, readings);
    return readings;
  }
  /** What one highlight was at a half hour, if the device sent it that day. */
  private readingsAt(one: LatestReading, highlight: IHighlight, step: number) {
    const day = this.measured[String(highlight.id)];
    const found = day?.devices[String(one.device.id)]?.[step];
    return found ? readingsOf(one, [highlight], { payload: found.values }) : [];
  }
  private readingOnMap(one: LatestReading): Reading | undefined {
    const usual = onMap(this.readingsNow(one), one.device.meta ?? {});
    if (this.isNow || !usual) return usual;
    const highlight = this.highlights.find(
      ({ id }) => String(id) === usual.highlight,
    );
    return (
      highlight &&
      this.readingsAt(one, highlight, this.step).find(
        ({ id }) => id === usual.id,
      )
    );
  }

  // ---------- the map
  private readonly placed = $derived.by(() => {
    const groups = this.sites.map((site) => ({
      site,
      devices: this.of(site).filter(isPlaced),
    }));
    return groups.filter(({ devices }) => devices.length);
  });
  /** Sites that are shown as one mark, because their devices are too close. */
  private readonly together = $derived.by(
    () => new Set<unknown>(this.togetherIds ? this.togetherIds.split(" ") : []),
  );
  /** As text, so that zooming changes nothing until one of them falls apart. */
  private readonly togetherIds = $derived.by(() =>
    this.placed
      .filter(
        ({ site, devices }) =>
          site !== this.site && gathered(devices, this.zoom),
      )
      .map(({ site }) => site.id)
      .join(" "),
  );
  /** `words` puts a state and a reading in the words of the page. */
  public marks(words: {
    reading: (reading: Reading) => string;
    offline: (count: number) => string;
    attention: (count: number) => string;
    state: (state: State) => string;
    problem: (kind: ProblemKind) => string;
  }): Mark[] {
    const sites = this.placed
      .filter(({ site }) => this.together.has(site.id))
      .map(({ site, devices }): Mark => {
        const { offline, attention } = this.countsOf(devices);
        return {
          id: String(site.id),
          kind: "site",
          name: site.name,
          value: offline
            ? words.offline(offline)
            : attention
              ? words.attention(attention)
              : "",
          state: offline ? "offline" : attention ? "attention" : "online",
          chosen: false,
          ...middle(devices)!,
        };
      });
    const devices = this.latest
      .filter(
        ({ device }) => isPlaced(device) && !this.together.has(device.site),
      )
      .map((one): Mark => {
        const { device } = one;
        const state = this.stateOf(device);
        const reading = state === "online" ? this.readingOnMap(one) : undefined;
        const trouble = state === "attention" && this.troubleOf(device);
        return {
          id: String(device.id),
          kind: "device",
          name: device.name,
          value: trouble
            ? words.problem(trouble.kind)
            : state !== "online"
              ? words.state(state)
              : reading?.state === "ok"
                ? words.reading(reading)
                : "",
          state,
          chosen: device === this.chosen,
          lat: device.lat!,
          lng: device.lng!,
        };
      });
    return [...sites, ...devices];
  }

  // ---------- the layer
  public readonly layers = $derived.by(() =>
    this.highlights.filter(({ onMap }) => onMap),
  );
  public readonly layer = $derived.by(() =>
    this.layers.find(({ id }) => id === this.picked),
  );
  public choose = (layer: string) => {
    this.picked = layer;
    try {
      localStorage.setItem(LAYER, layer);
    } catch {
      // Then it is only for this visit.
    }
  };
  public readonly layerWaits = $derived.by(
    () => !!this.layer && !this.measured[String(this.layer.id)],
  );
  private average(readings: Reading[]) {
    const values = readings.flatMap(({ state, value }) =>
      state === "ok" && value !== null ? [value] : [],
    );
    return values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : undefined;
  }
  /** What the layer was for each device at every half hour. Worked out once. */
  private readonly layerDay = $derived.by(() => {
    const { layer } = this;
    const day = layer && this.measured[String(layer.id)];
    if (!day) return undefined;
    // Who has which sensors hardly changes, and messages come all the time.
    const one = new Map(this.kinds.map((kind) => [kind.device.id, kind]));
    return new Map(
      Object.entries(day.devices).map(([id, moments]) => {
        const kind = one.get(id as any);
        let [before, value] = [
          undefined as unknown,
          undefined as number | undefined,
        ];
        return [
          id,
          moments.map((found) => {
            if (!found || !kind) return undefined;
            const same = JSON.stringify(found.values);
            if (same !== before) {
              before = same;
              value = this.average(
                readingsOf(kind, [layer], { payload: found.values }),
              );
            }
            return value;
          }),
        ];
      }),
    );
  });
  /** The devices as they were when the page read them, for what changes seldom. */
  private kinds = $state.raw<LatestReading[]>([]);
  private readonly reach = $derived.by(() => {
    const reach = new Map<unknown, number>();
    for (const { site, devices } of this.placed)
      reach.set(site.id, spreadOf(devices));
    return reach;
  });
  public readonly shownLayer = $derived.by(
    (): (Layer & { empty: boolean }) | undefined => {
      const { layer, layerDay } = this;
      if (!layer || !layerDay) return undefined;
      const inScope = new Set(this.scope.map(({ id }) => String(id)));
      const day = [...layerDay]
        .filter(([id]) => inScope.has(id))
        .flatMap(([, values]) => values.filter((value) => value !== undefined));
      const measured = this.latest.flatMap((one) => {
        const { device } = one;
        if (!isPlaced(device) || !isSending(this.stateOf(device))) return [];
        const now =
          this.isNow && this.isRecent(one)
            ? this.average(
                this.readingsNow(one).filter(
                  ({ highlight }) => highlight === String(layer.id),
                ),
              )
            : undefined;
        const value = now ?? layerDay.get(String(device.id))?.[this.step];
        if (value === undefined) return [];
        const reach = this.reach.get(device.site) ?? spreadOf([device]);
        return [
          {
            lat: device.lat,
            lng: device.lng,
            value,
            reach,
            id: String(device.id),
          },
        ];
      });
      const now = measured
        .filter(({ id }) => inScope.has(id))
        .map(({ value }) => value);
      const range = rangeOf([...day, ...now], layer.show);
      return {
        show: layer.show,
        range: range ?? [0, 0],
        measured,
        empty: !range,
      };
    },
  );
  private isRecent = ({ message }: LatestReading) =>
    !!message &&
    !message.maintenance &&
    this.clock.current - +new Date(message.receivedAt) < DAY;

  // ---------- reading it all
  public load = async () => {
    const [sites, latest, highlights] = await Promise.all([
      new SiteModel().all(),
      this.api.latest(),
      new HighlightModel().all(),
      this.problems.load(),
    ]);
    this.sites = sites;
    this.latest = this.kinds = latest;
    this.highlights = highlights;
    this.loadReplay();
    this.api.pullStatistics().then(
      ({ deviceWeeklyCounts }) => (this.weeks = deviceWeeklyCounts),
      (error) => console.error("Error counting the messages:", error),
    );
    return this;
  };
  public loadReplay = async () => {
    if (!this.started) return;
    try {
      const [replay, ...days] = await Promise.all([
        this.api.heard(),
        ...Object.keys(this.measured).map(async (id) => ({
          [id]: await this.api.measured(id),
        })),
      ]);
      this.replay = replay;
      this.measured = Object.assign({}, this.measured, ...days);
      this.replayFailed = false;
    } catch (error) {
      console.error("Error reading the last day:", error);
      this.replayFailed = !this.replay;
    }
  };
  public layerFailed = $state(false);
  private readonly measuring = new Set<string>();
  private measure = async (id: string) => {
    if (this.measured[id] || this.measuring.has(id)) return;
    this.measuring.add(id);
    this.layerFailed = false;
    try {
      const day = await this.api.measured(id);
      this.measured = { ...this.measured, [id]: day };
    } catch (error) {
      console.error("Error reading the last day of a highlight:", error);
      this.layerFailed ||= id === String(this.layer?.id);
    }
    this.measuring.delete(id);
  };
  /** Which highlights the page needs the day of: the layer, and in the past the labels. */
  public readonly needs = $derived.by(() => {
    const ids = new Set(this.layer ? [String(this.layer.id)] : []);
    if (!this.isNow) {
      for (const one of this.latest) {
        if (this.together.has(one.device.site)) continue;
        const usual = onMap(this.readingsNow(one), one.device.meta ?? {});
        if (usual) ids.add(usual.highlight);
      }
    }
    return [...ids].filter((id) => !this.measured[id]);
  });
  public fetchNeeds() {
    if (this.replay) for (const id of this.needs) this.measure(id);
  }

  // ---------- the replay
  private timer?: ReturnType<typeof setInterval>;
  public play = () => {
    if (!this.replay) return;
    if (this.isNow) this.step = 0;
    this.playing = true;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.step++;
      if (this.isNow) this.pause();
    }, TEMPO);
  };
  public pause = () => {
    clearInterval(this.timer);
    this.playing = false;
  };
  public goTo = (step: number) => {
    this.pause();
    this.step = Math.max(0, Math.min(STEPS, step));
  };
  public backToNow = () => this.goTo(STEPS);

  // ---------- live
  private waiting = new Map<string, SocketMessage<FireHoseEvent>[]>();
  private batch?: ReturnType<typeof setTimeout>;
  private heard = (event: SocketMessage<FireHoseEvent>) => {
    const id = String(event.device?.id ?? "");
    if (!id) return;
    this.waiting.set(id, [...(this.waiting.get(id) ?? []), event]);
    this.batch ??= setTimeout(this.takeOver, TOGETHER);
  };
  private takeOver = () => {
    this.batch = undefined;
    const waiting = this.waiting;
    this.waiting = new Map();
    const unknown = [...waiting.keys()].some(
      (id) => !this.latest.some(({ device }) => String(device.id) === id),
    );
    const first = !this.started;
    this.latest = this.latest.map((one) => {
      const events = waiting.get(String(one.device.id)) ?? [];
      return events.reduce(this.withEvent, one);
    });
    // A device that was added since, or the first one that ever reported.
    if (unknown || (first && this.started)) this.reload();
  };
  private withEvent = (
    one: LatestReading,
    { topic, message, device }: SocketMessage<FireHoseEvent>,
  ): LatestReading => {
    const { lastTouched, name, lat, lng, site, profile } = device!;
    const changed = {
      ...one,
      device: { ...one.device, lastTouched, name, lat, lng, site, profile },
    };
    if (kindOf(topic) !== "reading") return changed;
    const receivedAt = new Date().toISOString();
    return {
      ...changed,
      message: { topic, receivedAt, ...contentOf(topic, String(message)) },
    };
  };
  private reload = () => {
    this.load().catch((error) =>
      console.error("Error reading the fleet again:", error),
    );
  };

  /** Follows what the devices send. Gives back how to stop. */
  public follow() {
    LocalSocket.instance.listen("devices", this.heard);
    const stop = this.problems.follow();
    return () => {
      stop();
      LocalSocket.instance.forget("devices", this.heard);
      clearTimeout(this.batch);
      this.pause();
    };
  }
}
