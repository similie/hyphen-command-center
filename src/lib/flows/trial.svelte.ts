import type {
  FlowDocument,
  FlowTrial,
  StoredMessage,
} from "$lib/api/ellipsies/types";
import { FlowModel } from "$lib/api/ellipsies/models";
import { whyNot } from "$lib/editing.svelte";
import { t } from "$lib/i18n";
import { stepOf } from "./drawing";

const RUN_AFTER = 350;
/** One message on a trial through the drawing. It runs again with every change. */
export class Trial {
  public messages = $state.raw<StoredMessage[]>([]);
  public more = $state(false);
  public listed = $state(false);
  public message = $state.raw<StoredMessage>();
  /** What somebody wrote in its place. */
  public written = $state<string>();
  public result = $state.raw<FlowTrial>();
  public busy = $state(false);
  public problem = $state("");
  /** What another system would say, by step. */
  public answers = $state.raw<Record<string, unknown>>({});

  private readonly api = new FlowModel();
  private runner: ReturnType<typeof setTimeout> | undefined;
  private asked = 0;
  private from = "";
  /** Steps with an answer that another system really gave, to this message. */
  private readonly real = new Set<string>();

  public constructor(private readonly drawing: () => FlowDocument) {}

  /** The messages this flow would get. Again when it starts somewhere else. */
  public async begin() {
    const { start } = this.drawing();
    const from = JSON.stringify(start);
    if (from === this.from) return this.run();
    this.from = from;
    this.listed = false;
    this.messages = [];
    await this.list();
    const { message, messages } = this;
    // One that somebody chose stays, also when this flow wouldn't get it any more.
    if (!message && messages.length) this.message = messages[0];
    return this.run();
  }
  public async list() {
    const { start } = this.drawing();
    try {
      const found = await this.api.messages(start, this.messages.at(-1)?.receivedAt);
      if (JSON.stringify(start) !== this.from) return;
      this.messages = [...this.messages, ...found];
      this.more = found.length >= 25;
      this.problem = "";
    } catch (error) {
      console.error("Error reading messages for a trial:", error);
      this.problem = whyNot(error, t("The messages did not load. Try again in a moment."));
      this.from = "";
    }
    this.listed = true;
  }
  public choose(message: StoredMessage) {
    this.answers = Object.fromEntries(
      Object.entries(this.answers).filter(([step]) => !this.real.has(step)),
    );
    this.real.clear();
    this.message = message;
    this.written = undefined;
    return this.run();
  }
  /** Undefined: as the device sent it. */
  public write(text: string | undefined) {
    this.written = text;
    this.soon();
  }
  /** Undefined takes the answer away. */
  public answer(step: string, answer?: unknown) {
    this.real.delete(step);
    const { [step]: _old, ...others } = this.answers;
    this.answers = answer === undefined ? others : { ...others, [step]: answer };
    return this.run();
  }

  public soon() {
    clearTimeout(this.runner);
    this.runner = setTimeout(() => void this.begin(), RUN_AFTER);
  }
  /** `ask` is a step that really asks another system this time. */
  public async run(ask?: string) {
    clearTimeout(this.runner);
    const mine = ++this.asked;
    const document = this.drawing();
    const content = this.content();
    if ("odd" in content) return void (this.problem = content.odd);
    const { message } = this;
    if (!message && !("content" in content)) return void (this.result = undefined);
    const { kind, id: device } = document.start.from;
    // Hyphen doesn't store what another system answers, so the message goes along.
    const chosen = message && (kind === "connection"
      ? { device: message.device.id, topic: message.topic, content: message.content }
      : { stored: message.id });
    this.busy = true;
    try {
      const result = await this.api.try({
        document,
        message: {
          ...(chosen ?? (kind === "device" && { device })),
          ...content,
        },
        answers: this.answers,
        ...(ask && { ask: [ask] }),
      });
      if (mine !== this.asked) return;
      this.result = result;
      this.problem = "";
      // It stays, so that the next change doesn't have to ask again.
      const name = stepOf(document, ask)?.settings.as as string;
      const [came] = (ask && result.steps[ask]?.visits[0]?.went) || [];
      if (ask && came && !came.out) {
        this.answers = { ...this.answers, [ask]: came.found[name] };
        this.real.add(ask);
      }
    } catch (error) {
      if (mine !== this.asked) return;
      console.error("Error trying a flow:", error);
      this.problem = whyNot(error, t("The trial did not work. Try again in a moment."));
    } finally {
      if (mine === this.asked) this.busy = false;
    }
  }
  private content(): { content?: unknown } | { odd: string } {
    const { written, message } = this;
    if (written === undefined) return {};
    try {
      return { content: JSON.parse(written) };
    } catch {
      // Some devices send plain text.
      if (typeof message?.content === "string") return { content: written };
      return { odd: t("This isn't JSON yet") };
    }
  }
  public stop() {
    clearTimeout(this.runner);
    this.asked++;
    this.busy = false;
  }
}
