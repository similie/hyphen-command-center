import { DeviceBuildSettings, DeviceModel } from "$lib/api/ellipsies/models";
import type { IDevice, IDeviceProfile } from "$lib/api/ellipsies/types";
import { asked, changesOf, type AskedSetting } from "./flashing";

/** Other settings for one device, without new firmware. It goes back when they don't work. */
export class TrySettings {
  /** Only what can change that way. */
  public rows = $state<AskedSetting[]>([]);
  /** Those that go back to what the profile says. */
  public back = $state<string[]>([]);
  public step = $state<"reading" | "ready" | "failed">("reading");
  /** Whether the server can protect what it keeps. Without that, nothing is sent. */
  public can = $state(true);

  public constructor(
    private readonly device: IDevice,
    private readonly profile: IDeviceProfile,
  ) {
    void this.read();
  }

  public read = async () => {
    this.step = "reading";
    try {
      const [possible, { keeps, settings }] = await Promise.all([
        new DeviceModel().settingsToTry(this.device.identity),
        new DeviceBuildSettings().of(String(this.device.id)),
      ]);
      this.can = keeps;
      this.rows = asked(this.profile, settings).filter(({ key }) => key in possible);
      this.step = "ready";
    } catch (error) {
      console.error("Error reading the settings of a device:", error);
      this.step = "failed";
    }
  };

  public readonly values = $derived.by((): Record<string, unknown> => {
    const typed = this.rows.filter(({ key }) => !this.back.includes(key));
    return {
      ...changesOf(typed),
      ...Object.fromEntries(this.back.map((key) => [key, null])),
    };
  });
  public send = () =>
    new DeviceModel().trySettings(
      this.device.identity,
      $state.snapshot(this.values) as Record<string, unknown>,
    );
}
