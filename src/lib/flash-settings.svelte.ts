import type { IDeviceProfile } from "$lib/api/ellipsies/types";
import { DeviceBuildSettings } from "$lib/api/ellipsies/models";
import { asked, changesOf, type AskedSetting, type OwnSettings } from "./flashing";

/** What is asked when somebody flashes one device, and what is kept for the next time. */
export class FlashSettings {
  public rows = $state<AskedSetting[]>([]);
  public step = $state<"reading" | "ready" | "failed">("reading");
  /** Whether the server can protect what it keeps. */
  public can = $state(true);
  public keep = $state(true);
  private readonly api = new DeviceBuildSettings();

  public constructor(
    private readonly device: string,
    private readonly profile: IDeviceProfile,
  ) {
    void this.read();
  }

  public read = async () => {
    this.step = "reading";
    try {
      this.take(await this.api.of(this.device));
      this.step = "ready";
    } catch (error) {
      console.error("Error reading the settings of a device:", error);
      this.step = "failed";
    }
  };
  private take({ keeps, settings }: OwnSettings) {
    this.can = keeps;
    if (!keeps) this.keep = false;
    this.rows = asked(this.profile, settings);
  }

  /** Back to the value of the profile, right away. What was typed in the others stays. */
  public back = async (key: string) => {
    const { settings } = await this.api.keep(this.device, { [key]: null });
    const now = asked(this.profile, settings).find((row) => row.key === key);
    this.rows = this.rows.map((row) => (row.key === key && now ? now : row));
  };

  /** Keeps what was typed, when that is wanted, and gives it to the build. */
  public answers = async () => {
    const changes = changesOf($state.snapshot(this.rows) as AskedSetting[]);
    if (this.keep && Object.keys(changes).length) {
      this.take(await this.api.keep(this.device, changes));
    }
    return changes;
  };
}
