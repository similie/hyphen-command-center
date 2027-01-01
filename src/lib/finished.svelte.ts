import { FirmwareModel, HeartbeatModel } from "$lib/api/ellipsies/models";
import type { IHeartbeat } from "$lib/api/ellipsies/types";
import { onBoard, type Firmware, type OnBoard } from "./firmware";

/** The finished firmware that one device can get, and what runs on it now. */
export class FinishedFirmware {
  /** The newest first. */
  public versions = $state.raw<Firmware[]>([]);
  public chosen = $state("");
  public on = $state.raw<OnBoard>(onBoard());
  /** The version that its last heartbeat named. */
  public now = $state("");
  public step = $state<"reading" | "ready" | "failed">("reading");
  public readonly version = $derived.by(() =>
    this.versions.find(({ id }) => id === this.chosen),
  );

  public constructor(
    private readonly identity: string,
    private readonly board: string,
  ) {
    void this.read();
  }

  public read = async () => {
    this.step = "reading";
    try {
      const [{ versions }, last] = await Promise.all([
        new FirmwareModel().all(),
        new HeartbeatModel()
          .find({ device: this.identity })
          .sort({ createdAt: "DESC" })
          .limit(1)
          .fetchOne() as Promise<IHeartbeat | undefined>,
      ]);
      this.versions = versions.filter(({ board }) => board === this.board);
      if (!this.version) this.chosen = this.versions[0]?.id ?? "";
      this.on = onBoard(last?.sys);
      this.now = last?.sys?.v ?? "";
      this.step = "ready";
    } catch (error) {
      console.error("Error reading the finished firmware:", error);
      this.step = "failed";
    }
  };
}
