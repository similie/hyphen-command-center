import {
  DeviceModel,
  type DayOfReadings,
  type IHighlight,
  type LatestReading,
} from "$lib/api";
import { newest } from "$lib/fleet";
import { readingsOf } from "$lib/highlights";

/** What devices sent last, read once for each profile or sensor on a page. */
export class Examples {
  private found = $state.raw<Record<string, LatestReading[]>>({});
  private days = $state.raw<Record<string, DayOfReadings>>({});
  private asked = new Set<string>();

  /** `from` is "profile <id>" or "sensor <id>". */
  public async read(from: string) {
    if (!from || this.asked.has(from)) return;
    this.asked.add(from);
    const [kind, id] = from.split(" ");
    try {
      const rows = await new DeviceModel().latest({ [kind]: id });
      this.found = { ...this.found, [from]: rows };
    } catch (error) {
      console.error("Error reading examples:", error);
      this.asked.delete(from);
    }
  }
  public async readDay(device: string) {
    if (this.asked.has(device)) return;
    this.asked.add(device);
    try {
      const day = await new DeviceModel().readings(device);
      this.days = { ...this.days, [device]: day };
    } catch (error) {
      console.error("Error reading the last day:", error);
      this.asked.delete(device);
    }
  }

  /** Nothing until they were read. */
  public of(from: string): LatestReading[] | undefined {
    return this.found[from];
  }
  public day(device: string): DayOfReadings | undefined {
    return this.days[device];
  }

  /**
   * How a highlight with one source reads the device that sent it last, before
   * that device changes anything itself.
   */
  public shown(from: string, highlight: IHighlight) {
    const readings = (this.of(from) ?? []).map((one) => {
      const plain = { ...one, settings: [] };
      const [reading] = readingsOf(plain, [highlight], one.message?.content);
      return { one: plain, reading };
    });
    const sent = readings.filter(
      ({ reading }) => reading && reading.state !== "missing",
    );
    const latest = newest((sent.length ? sent : readings).map(({ one }) => one));
    return readings.find(({ one, reading }) => one === latest && reading);
  }
}
