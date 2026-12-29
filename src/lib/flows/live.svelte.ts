import type { FlowLive } from "$lib/api/ellipsies/types";
import { FlowModel } from "$lib/api/ellipsies/models";

const EVERY = 10_000;
/** While past messages are on their way, somebody follows how far they are. */
const SOON = 2500;
/** What goes through a flow now, for as long as somebody looks at it. */
export class Live {
  public hours = $state(24);
  public now = $state.raw<FlowLive>();
  public failed = $state(false);
  private timer: ReturnType<typeof setInterval> | undefined;
  private sooner: ReturnType<typeof setTimeout> | undefined;
  private asked = 0;
  private readonly api = new FlowModel();

  public constructor(private readonly id: () => string) {}

  public look = async () => {
    clearTimeout(this.sooner);
    const mine = ++this.asked;
    try {
      const now = await this.api.live(this.id(), this.hours);
      if (mine !== this.asked) return;
      this.now = now;
      this.failed = false;
      if (now.past.some(({ open }) => open) && document.visibilityState === "visible")
        this.sooner = setTimeout(this.look, SOON);
    } catch (error) {
      if (mine !== this.asked) return;
      console.error("Error counting what goes through a flow:", error);
      this.failed = true;
    }
  };
  public over(hours: number) {
    this.hours = hours;
    return this.look();
  }
  public start() {
    this.stop();
    void this.look();
    this.timer = setInterval(() => {
      if (document.visibilityState === "visible") void this.look();
    }, EVERY);
  }
  public stop() {
    clearInterval(this.timer);
    clearTimeout(this.sooner);
    this.asked++;
  }
}
