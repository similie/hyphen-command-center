import { getContext, setContext } from "svelte";
import type {
  FlowCheck,
  FlowDocument,
  FlowStepKind,
  FlowWire,
  IFlow,
  IFlowVersion,
  LatestReading,
} from "$lib/api/ellipsies/types";
import {
  DeviceModel,
  FlowModel,
  FlowVersionModel,
} from "$lib/api/ellipsies/models";
import { whyNot } from "$lib/editing.svelte";
import { t } from "$lib/i18n";
import {
  addStep,
  changeStep,
  connect,
  disconnect,
  duplicate,
  move,
  outsAt,
  removeSteps,
  sameWire,
  START,
  stepOf,
  tidy,
  whyNoWire,
  wiresFrom,
  worksLike,
  type Spot,
} from "./drawing";
import { KINDS } from "./kinds";
import { Live } from "./live.svelte";
import { liveState, trialState, wentAlong, type CardState } from "./states";
import { Trial } from "./trial.svelte";
import { answersOn, serviceOf } from "./services";
import { samplesFrom, type Answers, type Sample } from "./values";
import type { Around } from "./words";

const SAVE_AFTER = 800;
const CHECK_AFTER = 250;
/** Typing in one field is one thing to undo. */
const SAME_CHANGE = 1500;
const MOST_UNDO = 100;

type Saving = "saved" | "waiting" | "saving" | "failed" | "clash";
/** Drawing, trying the draft on a message, or watching what runs. */
export type Mode = "draw" | "try" | "live";
/** The draft of one flow while somebody works on it. */
export class Studio {
  public flow = $state.raw<IFlow>()!;
  public drawing = $state.raw<FlowDocument>()!;
  /** The drawing that runs. */
  public version = $state.raw<IFlowVersion | undefined>();
  /** An earlier version somebody looks at. Nothing can be changed then. */
  public looking = $state.raw<IFlowVersion | undefined>();
  public around = $state.raw<Around>()!;

  public mode = $state<Mode>("draw");
  /** Next to the settings of a step: what a trial or the last hours say about it. */
  public tab = $state<"now" | "settings">("now");
  public readonly trial = new Trial(() => this.drawing);
  public readonly live = new Live(() => this.flow.id as string);

  public chosen = $state.raw<string[]>([]);
  public wire = $state.raw<FlowWire | undefined>();
  public check = $state.raw<FlowCheck>({ problems: [], warnings: [] });
  public checked = $state(false);
  public saving = $state<Saving>("saved");
  public problem = $state("");
  /** A list of steps is open for this spot. */
  public adding = $state.raw<Spot | undefined>();
  /** Goes up when somebody asks for the settings, so that the keyboard goes there. */
  public opened = $state(0);

  /** What other systems said last, for the steps behind one that sends. */
  public answers = $state.raw<Answers>({});

  private latest = $state.raw<LatestReading[]>([]);
  /** The same for a flow that starts from the answers of a connection. */
  private came = $state.raw<Sample[]>([]);
  private heardFor = "";
  private past = $state.raw<FlowDocument[]>([]);
  private future = $state.raw<FlowDocument[]>([]);
  private readonly api = new FlowModel();
  private last = { what: "", at: 0 };
  private saver: ReturnType<typeof setTimeout> | undefined;
  private checker: ReturnType<typeof setTimeout> | undefined;
  private saves: Promise<unknown> = Promise.resolve();
  private asked = 0;

  public readonly shown = $derived(
    this.looking?.document ??
      (this.mode === "live" ? this.version?.document : undefined) ??
      this.drawing,
  );
  public readonly editable = $derived(!this.looking && this.mode !== "live");
  /** The one step whose settings are open. */
  public readonly one = $derived(
    this.chosen.length === 1 ? this.chosen[0] : undefined,
  );
  public readonly step = $derived(stepOf(this.shown, this.one));
  public readonly samples = $derived(
    this.shown.start.from.kind === "connection"
      ? this.came
      : samplesFrom(this.latest, this.shown.start.topics),
  );
  /** The topics of the newest readings, whichever this flow takes. */
  public readonly heard = $derived(
    this.latest.flatMap(({ device: { identity }, message }) =>
      message ? [{ topic: message.topic, identity }] : [],
    ),
  );
  public readonly canUndo = $derived(this.editable && this.past.length > 0);
  public readonly canRedo = $derived(this.editable && this.future.length > 0);
  /** The draft does something else than what runs now. */
  public readonly changed = $derived(
    !worksLike(this.drawing, this.version?.document),
  );

  public constructor(flow: IFlow, around: Around, version?: IFlowVersion) {
    this.flow = flow;
    this.drawing = flow.draft;
    this.around = around;
    this.version = version;
  }

  // ---------- drawing, trying or watching
  public turnTo(mode: Mode) {
    if (mode === this.mode && !this.looking) return;
    if (mode === "live" && !this.version) return;
    // What was chosen is maybe not in the other drawing.
    this.view();
    this.mode = mode;
    this.tab = "now";
    if (mode === "live") this.live.start();
    else this.live.stop();
    if (mode === "try") void this.trial.begin();
    else this.trial.stop();
  }
  /** What the card of a step says now, or nothing while somebody draws. */
  public stateOf(id: string): CardState | undefined {
    if (this.looking) return undefined;
    const { result } = this.trial;
    if (this.mode === "try") return result && trialState(this.shown, result, id);
    const { now } = this.live;
    return this.mode === "live" && now ? liveState(this.shown, now, id) : undefined;
  }
  /** How many messages went along a wire, or nothing while somebody draws. */
  public countOn(wire: FlowWire): number | undefined {
    if (this.looking || this.mode === "draw") return undefined;
    const counts = this.mode === "try" ? this.trial.result : this.live.now;
    return counts && wentAlong(counts.wires, wire);
  }

  // ---------- changing
  /** `what` is the same for every letter that goes into one field. */
  public change(next: FlowDocument, what = "") {
    if (!this.editable || next === this.drawing) return;
    const now = Date.now();
    const same =
      !!what && what === this.last.what && now - this.last.at < SAME_CHANGE;
    if (!same) this.past = [...this.past, this.drawing].slice(-MOST_UNDO);
    this.last = { what, at: now };
    this.future = [];
    this.put(next);
  }
  private put(next: FlowDocument) {
    const from = JSON.stringify(this.drawing.start.from);
    this.drawing = next;
    this.chosen = this.chosen.filter((id) => id === START || stepOf(next, id));
    this.wire = next.wires.find((one) => this.wire && sameWire(one, this.wire));
    if (from !== JSON.stringify(next.start.from)) void this.listen();
    void this.hear();
    if (this.mode === "try") this.trial.soon();
    this.saveSoon();
    this.checkSoon();
  }
  public undo() {
    const before = this.past.at(-1);
    if (!this.canUndo || !before) return;
    this.past = this.past.slice(0, -1);
    this.future = [this.drawing, ...this.future];
    this.last = { what: "", at: 0 };
    this.put(before);
  }
  public redo() {
    const [next, ...rest] = this.future;
    if (!this.canRedo || !next) return;
    this.past = [...this.past, this.drawing];
    this.future = rest;
    this.last = { what: "", at: 0 };
    this.put(next);
  }

  public choose(id?: string) {
    this.wire = undefined;
    this.chosen = id ? [id] : [];
  }
  /** Chooses it and goes to its settings. Nothing: what is left to do. */
  public open(id?: string) {
    this.choose(id);
    this.opened++;
  }
  public add(kind: FlowStepKind, spot: Spot) {
    if (!this.editable) return;
    const settings = KINDS[kind].settings?.(this.samples) ?? {};
    const { drawing, id } = addStep(this.drawing, { kind, settings }, spot);
    this.adding = undefined;
    this.change(drawing);
    this.open(id);
  }
  /** Why it isn't possible, or nothing. */
  public join(wire: FlowWire) {
    const why = whyNoWire(this.drawing, wire);
    if (!why) this.change(connect(this.drawing, wire));
    return why;
  }
  public cut(wire: FlowWire) {
    this.change(disconnect(this.drawing, wire));
  }
  public remove(ids: string[]) {
    this.change(removeSteps(this.drawing, ids));
  }
  /** What is chosen on the canvas: steps, or a wire. */
  public removeChosen() {
    if (this.wire) return this.cut(this.wire);
    const steps = this.chosen.filter((id) => id !== START);
    if (steps.length) this.remove(steps);
  }
  public copy(id: string) {
    const { drawing, id: other } = duplicate(this.drawing, id);
    this.change(drawing);
    this.open(other);
  }
  public set(id: string, settings: Record<string, unknown>, what?: string) {
    const key = `${id} ${what ?? Object.keys(settings).join()}`;
    this.change(changeStep(this.drawing, id, { settings }), key);
  }
  public rename(id: string, title: string) {
    this.change(changeStep(this.drawing, id, { title }), `${id} title`);
  }
  public start(start: Partial<FlowDocument["start"]>, what = "") {
    this.change(
      { ...this.drawing, start: { ...this.drawing.start, ...start } },
      what && `start ${what}`,
    );
  }
  public place(places: Record<string, { x: number; y: number }>, what = "") {
    this.change(move(this.drawing, places), what);
  }
  /** Where a step from the list goes: after the chosen one, or where the drawing ends. */
  public next(): Spot {
    const open = (id: string) => {
      const out = outsAt(this.drawing, id).find(
        (one) => !wiresFrom(this.drawing, id, one).length,
      );
      return out === undefined ? undefined : { after: id, out };
    };
    const { one, drawing } = this;
    if (one) {
      const [first] = outsAt(drawing, one);
      if (stepOf(drawing, one)?.kind !== "send")
        return open(one) ?? { after: one, out: first };
      // Beside a step that sends, so the message goes to both.
      const into = drawing.wires.find(({ to }) => to === one);
      if (into) return { after: into.from, out: into.out };
    }
    // Only somebody who asks for it goes on with an answer.
    const others = drawing.steps.filter(({ kind }) => kind !== "send");
    const ids = [START, ...others.map(({ id }) => id)];
    for (const id of ids) {
      const end = !wiresFrom(drawing, id).length && open(id);
      if (end) return end;
    }
    return { after: START };
  }
  public tidy() {
    this.change(tidy(this.drawing));
  }

  // ---------- what isn't right yet
  public problemsOf(id: string) {
    const { problems, warnings } = this.check;
    return {
      problems: problems.filter(({ step }) => step === id),
      warnings: warnings.filter(({ step }) => step === id),
    };
  }
  private checkSoon() {
    clearTimeout(this.checker);
    this.checker = setTimeout(() => void this.look(), CHECK_AFTER);
  }
  public async look() {
    clearTimeout(this.checker);
    const mine = ++this.asked;
    const { drawing } = this;
    try {
      const check = await this.api.check(drawing, this.flow.id as string);
      if (mine !== this.asked) return;
      this.check = check;
      this.checked = true;
    } catch (error) {
      console.error("Error checking a flow:", error);
    }
  }
  /** The newest reading of each device the messages come from. */
  public async listen() {
    const { kind, id } = this.drawing.start.from;
    void this.hear();
    this.came = [];
    if (kind !== "everything" && !id) return void (this.latest = []);
    try {
      if (kind === "connection") {
        const found = await this.lastFrom(id!);
        if (this.drawing.start.from.id === id) this.came = found;
        return;
      }
      this.latest = await new DeviceModel().latest(
        kind === "everything" ? {} : { [kind]: id },
      );
    } catch (error) {
      // Then there are no names to choose from, and everything else works.
      console.error("Error reading the last messages:", error);
      this.latest = [];
    }
  }

  /** What a connection answered last, in any flow. */
  private async lastFrom(id: string): Promise<Sample[]> {
    const start = { from: { kind: "connection" as const, id }, topics: [] };
    const found = await this.api.messages(start);
    return found.map(({ device, topic, receivedAt, content }) => ({
      device: device.name || device.identity,
      topic,
      at: receivedAt,
      content,
    }));
  }
  /** Again when a step follows another one that sends. */
  private async hear() {
    const { drawing, around } = this;
    const followed = drawing.steps.filter(
      ({ id, kind, settings }) =>
        kind === "send" && settings.connection && wiresFrom(drawing, id).length,
    );
    const asked = JSON.stringify(followed.map(({ id, settings }) => [id, settings]));
    if (asked === this.heardFor) return;
    this.heardFor = asked;
    try {
      const found = await Promise.all(
        followed.map(async ({ id, settings }) => {
          const connection = around.connections.find((one) => one.id === settings.connection);
          const action = serviceOf(around.services, connection)?.actions.find(
            ({ name }) => name === settings.action,
          );
          if (action && !answersOn(action)) return [[id, undefined]];
          const [last] = await this.lastFrom(settings.connection as string);
          return last ? [[id, settings.whole ? [last.content] : last.content]] : [];
        }),
      );
      if (asked === this.heardFor) this.answers = Object.fromEntries(found.flat());
    } catch (error) {
      // As in listen(): then there are no names to choose from.
      console.error("Error reading the last answers:", error);
      this.heardFor = "";
    }
  }

  // ---------- saving
  private saveSoon() {
    if (this.saving === "clash") return;
    this.saving = "waiting";
    clearTimeout(this.saver);
    this.saver = setTimeout(() => void this.save(), SAVE_AFTER);
  }
  /** One after another, so an older drawing never lands on a newer one. */
  public save(evenSo = false): Promise<boolean> {
    clearTimeout(this.saver);
    const work = this.saves.then(() => this.saveNow(evenSo));
    this.saves = work;
    return work;
  }
  /** Whether the saved draft is still the one this page knows. If not, it says so. */
  private async isOurs(evenSo = false) {
    const { id, draft } = this.flow;
    const now = await this.api.find({ id } as any).fetchOne();
    if (!now) {
      this.problem = t("Somebody deleted this flow, so it can't be saved any more.");
      this.saving = "failed";
      return false;
    }
    if (evenSo || JSON.stringify(now.draft) === JSON.stringify(draft)) return true;
    this.saving = "clash";
    return false;
  }
  private async saveNow(evenSo: boolean): Promise<boolean> {
    const { drawing, flow } = this;
    if (this.saving === "saved") return true;
    if (this.saving === "clash" && !evenSo) return false;
    this.saving = "saving";
    this.problem = "";
    try {
      if (!(await this.isOurs(evenSo))) return false;
      this.flow = await this.api.put(flow.id as string, { draft: drawing });
      // More was drawn in the meantime, and its own timer runs.
      this.saving = this.drawing === drawing ? "saved" : "waiting";
      return true;
    } catch (error) {
      console.error("Error saving a flow:", error);
      this.problem = whyNot(error, t("Your changes are still here. Try again in a moment."));
      this.saving = "failed";
      return false;
    }
  }
  public get unsaved() {
    return this.saving !== "saved";
  }

  /** Its name, its notes, and whether it is on. They count at once. */
  public async tell(values: Partial<Pick<IFlow, "name" | "notes" | "enabled">>) {
    const work = this.saves.then(async () => {
      const { draft: _ours, ...flow } = await this.api.put(
        this.flow.id as string,
        values,
      );
      // The draft stays the one we know, or a clash would go unnoticed.
      this.flow = { ...flow, draft: this.flow.draft };
    });
    this.saves = work.catch(() => {});
    return work;
  }
  /** Looks at an earlier version, or back to the draft. */
  public view(version?: IFlowVersion) {
    if (version && this.mode !== "draw") this.turnTo("draw");
    this.looking = version;
    this.adding = undefined;
    this.choose();
  }
  /** Goes on from an earlier version. */
  public take(version: IFlowVersion) {
    this.view();
    this.change(version.document);
  }

  /** Messages go through the draft from now on. */
  public async publish(): Promise<boolean> {
    if (!(await this.save())) return false;
    // The API publishes what is saved, so it has to be what is on this screen.
    try {
      if (!(await this.isOurs())) return false;
    } catch (error) {
      console.error("Error publishing a flow:", error);
      this.problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
      return false;
    }
    return this.run();
  }
  /** Back to an earlier version. The draft stays as it is. */
  public async run(version?: IFlowVersion): Promise<boolean> {
    this.problem = "";
    try {
      const id = this.flow.id as string;
      const flow = await this.api.publish(id, version?.id as string | undefined);
      // As in tell(): the draft stays the one we know.
      this.flow = { ...flow, draft: this.flow.draft };
      this.version =
        version ??
        (await new FlowVersionModel().find({ id: flow.version! }).fetchOne()) ??
        undefined;
      if (this.mode === "live") void this.live.look();
      return true;
    } catch (error) {
      console.error("Error publishing a flow:", error);
      this.problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
      return false;
    }
  }
  public stop() {
    clearTimeout(this.saver);
    clearTimeout(this.checker);
    this.trial.stop();
    this.live.stop();
  }
}

const KEY = Symbol("studio");
export const setStudio = (studio: Studio) => setContext(KEY, studio);
export const useStudio = () => getContext<Studio>(KEY);
