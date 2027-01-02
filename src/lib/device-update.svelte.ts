import { DeviceStream, LocalSocket, type IDeviceConfig } from "$lib/api";
import { clock } from "$lib/stores/clock";
import type { SocketMessage } from "$lib/types";
import { decodeBufferJson } from "$lib/utils";
import { fromStore } from "svelte/store";
import { reported } from "./flashing";
import {
  isQuiet,
  isRunning,
  LOOK_BACK,
  stageAt,
  updateOf,
  type Heard,
} from "./updates";

const MOST = 500;

/** The update over the air of one device. It is found again when somebody comes back to the page. */
export class DeviceUpdate {
  /** The oldest first. */
  public heard = $state.raw<Heard[]>([]);
  /** When somebody asked for it on this page. */
  private ordered = $state<number>();
  private heardAt = $state(0);
  /** What was said before this is about another one. */
  private from = 0;
  private readonly clock = fromStore(clock);

  public readonly now = $derived.by(() => updateOf(this.heard, this.ordered));
  public readonly stage = $derived.by(
    () => this.now && stageAt(this.now, this.heardAt, this.clock.current),
  );
  public readonly runs = $derived.by(() => isRunning(this.stage));
  /** It broke off, as the device says, or as its silence does after it told how far it was. */
  public readonly held = $derived.by(
    () =>
      this.stage === "waiting" ||
      (this.stage === "quiet" && this.now?.percent !== undefined),
  );

  public constructor(private readonly identity: string) {}

  /** Before asking, because a quick device answers at once. */
  public order = async (ask: () => Promise<IDeviceConfig>) => {
    this.forget();
    this.ordered = this.heardAt = this.from = Date.now();
    try {
      const order = await ask();
      // By the clock of the server, as all that is stored.
      const at = +new Date(order?.createdAt as unknown as string);
      if (at) this.from = at;
    } catch (error) {
      this.forget();
      throw error;
    }
  };
  /** Once somebody saw how it ended. */
  public forget = () => {
    this.heard = [];
    this.ordered = undefined;
  };

  private hear = ({ message }: SocketMessage) => {
    const at = Date.now();
    this.heardAt = at;
    this.heard = [...this.heard, { at, said: reported(message) }];
  };

  /** What is stored: after a reload, or when this page may have missed something. */
  private read = async () => {
    const before = this.heard;
    const known = !!this.now;
    const rows = await new DeviceStream()
      .find({
        device: this.identity,
        topic: { contains: "/Config/OTA/ack/" },
        createdAt: { ">=": new Date(Date.now() - LOOK_BACK).toISOString() },
      } as any)
      .sort({ createdAt: "DESC" })
      .limit(MOST)
      .fetch();
    // What came in since is newer.
    if (this.heard !== before || known !== !!this.now) return;
    const stored = rows
      .map(({ createdAt, payload }) => ({
        at: +new Date(createdAt as unknown as string),
        said: reported(decodeBufferJson(payload as any)),
      }))
      .filter(({ at }) => at >= this.from)
      .reverse();
    const last = stored.at(-1);
    const found = updateOf(stored, this.ordered);
    if (!last || !found) return;
    // One that ended before somebody came is no news.
    if (!known && !isRunning(stageAt(found, last.at, Date.now()))) return;
    this.heard = stored;
    this.heardAt = last.at;
  };
  private look = () =>
    this.read().catch((error) =>
      console.error("Error reading how an update goes:", error),
    );

  /** Gives back how to stop. */
  public follow() {
    const topic = `device/${this.identity}/ota/ack`;
    LocalSocket.instance.listen(topic, this.hear);
    this.look();
    const stop = clock.subscribe((now) => {
      if (this.runs && isQuiet(this.heardAt, now)) this.look();
    });
    return () => {
      stop();
      LocalSocket.instance.forget(topic, this.hear);
    };
  }
}
