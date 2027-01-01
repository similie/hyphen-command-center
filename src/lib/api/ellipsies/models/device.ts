import { HttpMethod } from "@similie/http-connector";
import { type UUID } from "@similie/model-connect-entities";
import type { Visit } from "$lib/field/visit";
import type { BoardFiles, Firmware, Firmwares } from "$lib/firmware";
import { fromBuild, type OwnSettings } from "$lib/flashing";
import type { History, Range } from "$lib/history";
import type { PageSettings } from "$lib/public-page";
import { sendWatched } from "$lib/stores/connection";
import { HyphenModel, Refused } from "./base";
import {
  type DayOfReadings,
  type DeviceStatistics,
  type ICommandDescription,
  type IDevice,
  type IDeviceCertificate,
  type IDeviceConfig,
  type IDeviceProblem,
  type IDeviceProfile,
  type IDeviceRegistration,
  type IDeviceStream,
  type IHeartbeat,
  type ISourceRepository,
  type LatestReading,
  type SensorSetting,
  type Measured,
  type Replay,
} from "../types";

const MOST_IDS = 40;

export class DeviceModel extends HyphenModel<IDevice> {
  constructor() {
    super("devices");
  }

  public async pullStatistics(): Promise<DeviceStatistics> {
    const thisUrl = this.formatUrl(`statistics`);
    const statics = await this.connect<DeviceStatistics>(thisUrl);
    return statics;
  }

  /** The last reading of every device, or of those in one place. */
  public latest(
    of: { site?: string; profile?: string; sensor?: string; device?: string } = {},
  ): Promise<LatestReading[]> {
    return this.ask<LatestReading[]>(`latest?${new URLSearchParams(of)}`);
  }

  /** These devices. In parts, because the ids are in the address. */
  public async some(ids: string[]): Promise<IDevice[]> {
    const parts: Promise<IDevice[]>[] = [];
    for (let at = 0; at < ids.length; at += MOST_IDS) {
      const or = ids.slice(at, at + MOST_IDS).map((id) => ({ id }));
      parts.push(this.find({ or } as any).limit(MOST_IDS).fetch());
    }
    return (await Promise.all(parts)).flat();
  }

  /** Every reading of one device in the last 24 hours. */
  public readings(device: IDevice["id"] | string): Promise<DayOfReadings> {
    return this.ask<DayOfReadings>(
      `readings?${new URLSearchParams({ device: String(device) })}`,
    );
  }

  /** One reading over a day, a week, a month or a year. Without `on` the latest. */
  public history({
    on,
    ...query
  }: {
    device: string;
    reading: string;
    range: Range;
    on?: string;
  }): Promise<History> {
    return this.ask<History>(
      `history?${new URLSearchParams({ ...query, ...(on && { on }) })}`,
    );
  }

  /** How many seconds every device was silent, at each half hour of the last day. */
  public heard() {
    return this.ask<Replay<number>>("heard");
  }
  /** What one highlight was at each half hour of the last day. */
  public measured(highlight: string) {
    return this.ask<Replay<Measured>>(
      `measured?${new URLSearchParams({ highlight })}`,
    );
  }

  /** `command` is empty when this device doesn't take sensors from here. */
  public addSensor(
    device: IDevice["id"],
    identity: string,
    pin?: string,
  ): Promise<{ command: IDeviceConfig | null }> {
    return this.ask("sensor", HttpMethod.POST, {
      deviceId: device,
      identity,
      ...(pin && { pin }),
    });
  }

  /** It stays on the list until the device confirms, unless `removed`. */
  public removeSensor(
    device: IDevice["id"],
    sensorKey: string,
    listOnly = false,
  ): Promise<{ command: IDeviceConfig | null; removed: boolean }> {
    return this.ask("sensor", HttpMethod.DELETE, {
      deviceId: device,
      sensorKey,
      listOnly,
    });
  }

  /** Asks the device which sensors it has. */
  public refreshSensors(
    device: IDevice["id"],
  ): Promise<{ command: IDeviceConfig }> {
    return this.ask("sensor", HttpMethod.PUT, { deviceId: device });
  }

  /** How this device shows one of its sensors. */
  public saveSensorSetting(
    device: IDevice["id"],
    { key, nickname, overrides }: SensorSetting,
  ): Promise<SensorSetting> {
    return this.ask("sensor-setting", HttpMethod.PUT, {
      deviceId: device,
      key,
      nickname,
      overrides,
    });
  }

  public async setTimezone(
    model: IDevice,
    tz: number,
  ): Promise<DeviceConfigModel> {
    const thisUrl = this.formatUrl("timezone");
    return this.connect<DeviceConfigModel>(thisUrl, HttpMethod.POST, {
      deviceId: model.id,
      tz,
    });
  }

  public static isOnline(lastTouched?: Date, timeInMinutes = 15): boolean {
    if (!lastTouched) return false;
    const now = new Date();
    const diff = now.getTime() - new Date(lastTouched).getTime();
    return diff < timeInMinutes * 60 * 1000; // 15 minutes
  }

  public async invalidateCertificate(
    deviceId: string | UUID,
  ): Promise<IDevice | IDevice[]> {
    const thisUrl = this.formatUrl(`invalidate-certificate`);
    return this.connect<IDevice | IDevice[]>(thisUrl, HttpMethod.POST, {
      id: deviceId,
    });
  }

  public async buildArtifact(deviceId: string, buildId: string) {
    const thisUrl = this.formatUrl(`artifacts/${deviceId}/${buildId}`);
    const results = await this.connectRaw(thisUrl);
    if (!results.ok) throw new Refused(results.status);
    return results.blob();
  }

  /** Tells a device to fetch a build, or a finished firmware, and install it. */
  public updateOverTheAir(
    identity: string,
    what: { buildId: string } | { firmware: string },
  ): Promise<IDeviceConfig> {
    return this.ask("ota", HttpMethod.POST, { deviceId: identity, ...what });
  }

  /** Which settings of its profile a device can try without new firmware, and what each is for the board. */
  public settingsToTry(identity: string): Promise<Record<string, string>> {
    return this.ask(`settings/${encodeURIComponent(identity)}`);
  }
  /** It goes back to the ones it has when they don't work. */
  public trySettings(
    identity: string,
    values: Record<string, unknown>,
  ): Promise<IDeviceConfig> {
    return this.ask("settings", HttpMethod.POST, { deviceId: identity, values });
  }

  /** Builds firmware for a device. Gives back the id of the build, if there is one. */
  public async build(
    device: IDevice,
    config: Record<string, unknown>,
    onlog: (text: string) => void,
  ): Promise<string | undefined> {
    const url = this.formatUrl("local-flash");
    const response = await this.connectRaw(url, HttpMethod.POST, {
      device: device.id,
      config,
    });
    if (!response.ok || !response.body) {
      const answer = await response.json().catch(() => undefined);
      throw new Refused(response.status, answer?.message);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let build: string | undefined;
    let rest = "";
    const take = (chunk: string) => {
      const said = fromBuild(chunk);
      build = said.build ?? build;
      if (said.text) onlog(`${said.text}\n`);
    };
    for (;;) {
      const { done, value } = await reader.read();
      const all = rest + decoder.decode(value, { stream: !done });
      // A line can arrive in two halves.
      const end = done ? all.length : all.lastIndexOf("\n") + 1;
      take(all.slice(0, end));
      rest = all.slice(end);
      if (done) return build;
    }
  }
}

export class DeviceConfigModel extends HyphenModel<IDeviceConfig> {
  constructor() {
    super("devicesconfig");
  }

  /** `wait` holds it until the device has sent its next message. */
  public give(
    command: Pick<IDeviceConfig, "identity" | "actionName" | "actionType"> & {
      data?: string;
      wait?: boolean;
    },
  ): Promise<IDeviceConfig> {
    return this.ask("", HttpMethod.POST, command);
  }

  /** It can only be stopped before it leaves. */
  public cancel(id: IDeviceConfig["id"]): Promise<IDeviceConfig> {
    return this.ask("", HttpMethod.PUT, { query: { id } });
  }

  /** The newest first. */
  public recent(identity: string, most = 200): Promise<IDeviceConfig[]> {
    return this.find({ identity })
      .sort({ createdAt: "DESC" })
      .limit(most)
      .fetch();
  }

  public async publish(topic: string, message: string = "") {
    const thisUrl = this.formatUrl(`publish`);
    const results = await this.connectRaw(thisUrl, HttpMethod.POST, {
      topic,
      message,
    });

    const values = results.ok ? await results.json() : null;
    if (!values) {
      throw new Error(`Error publishing to topic ${topic}`);
    }
    return values as { ok: boolean };
  }

  public static getConfigTopic(data: Partial<IDeviceConfig>) {
    return `devices/config/${data.identity}`;
  }

  public static getConfigTopicAction(data: Partial<IDeviceConfig>) {
    return `${this.getConfigTopic(data)}/${data.actionType}/${data.actionName}`;
  }
}

export class HeartbeatModel extends HyphenModel<IHeartbeat> {
  constructor() {
    super("heartbeats");
  }
}

export class DeviceRegistration extends HyphenModel<IDeviceRegistration> {
  constructor() {
    super("registrations");
  }
}

/** Problems start and end by themselves. People only say who looks at them. */
export class DeviceProblemModel extends HyphenModel<any> {
  constructor() {
    super("problems");
  }
  /** What is open now, and what ended in the last 24 hours. */
  public recent(device?: string): Promise<IDeviceProblem[]> {
    return this.ask(`recent${device ? `?${new URLSearchParams({ device })}` : ""}`);
  }
  public take = (id: string) => this.change(id, "take");
  public release = (id: string) => this.change(id, "release");
  /** Only an update that was rolled back needs this. */
  public close = (id: string) => this.change(id, "close");
  private change(id: string, what: string): Promise<IDeviceProblem> {
    return this.ask(`${id}/${what}`, HttpMethod.POST);
  }
}

/** What one device is flashed with, where that differs from its profile. */
export class DeviceBuildSettings extends HyphenModel<any> {
  constructor() {
    super("buildsettings");
  }
  public of(device: string): Promise<OwnSettings> {
    return this.ask(`device/${device}`);
  }
  /** Only what changes. `null` goes back to the value of the profile. */
  public keep(
    device: string,
    values: Record<string, unknown>,
  ): Promise<OwnSettings> {
    return this.ask(`device/${device}`, HttpMethod.PUT, { values });
  }
  /** How many devices of a profile have a value of their own, by setting. */
  public counts(profile: string): Promise<Record<string, number>> {
    return this.ask(`profile/${profile}`);
  }
}

/** The finished firmware that this Hyphen has. */
export class FirmwareModel extends HyphenModel<any> {
  constructor() {
    super("firmware");
  }
  public all(): Promise<Firmwares> {
    return this.ask("versions");
  }
  /** Looks for new versions now, instead of once a day. */
  public look(): Promise<Firmwares> {
    return this.ask("look", HttpMethod.POST);
  }
  /** The file of a release, as it is. */
  public async load(file: Blob): Promise<Firmware> {
    const url = this.formatUrl("file");
    const sent = await sendWatched(url, () =>
      fetch(url, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: file,
      }),
    );
    const answer = await sent.json().catch(() => undefined);
    if (sent.ok) return answer;
    throw new Refused(sent.status, answer?.message);
  }
  public async drop(id: string): Promise<void> {
    await this.ask(`versions/${id}`, HttpMethod.DELETE);
  }
  /** With what belongs to this device. `config` counts for this time only. */
  public forBoard(
    id: string,
    device: string,
    config: Record<string, unknown>,
  ): Promise<BoardFiles> {
    return this.ask(`versions/${id}/board/${device}`, HttpMethod.POST, { config });
  }
}

/** What people without an account see of a device. */
export class PublicPages extends HyphenModel<any> {
  constructor() {
    super("publicpages");
  }
  public of(device: string): Promise<PageSettings> {
    return this.ask(`device/${device}`);
  }
  public keep(
    device: string,
    settings: Omit<PageSettings, "key">,
  ): Promise<PageSettings> {
    return this.ask(`device/${device}`, HttpMethod.PUT, settings);
  }
  /** The link of before opens nothing any more. */
  public newLink(device: string): Promise<PageSettings> {
    return this.ask(`device/${device}/link`, HttpMethod.POST);
  }
}

/** Made with the phone app. They are history, so nobody changes them. */
export class DeviceVisitModel extends HyphenModel<any> {
  constructor() {
    super("visits");
  }
  /** The last fifty to one device, the newest first. */
  public recent(device: string): Promise<Visit[]> {
    return this.ask(`recent?${new URLSearchParams({ device })}`);
  }
}

export class CommandDescriptionModel extends HyphenModel<ICommandDescription> {
  constructor() {
    super("commanddescriptions");
  }
  public all() {
    return this.find().sort({ name: "ASC" }).fetch();
  }
}

export class DeviceStream extends HyphenModel<IDeviceStream> {
  constructor() {
    super("streams");
  }
}

export class DeviceCertificate extends HyphenModel<IDeviceCertificate> {
  constructor() {
    super("certificates");
  }

  async downloadAsBlob(identity: string): Promise<Blob> {
    const thisUrl = this.formatUrl(`download/${identity}`);
    const results = await this.connectRaw(thisUrl);
    const blob = new Blob([await results.arrayBuffer()], {
      type: "application/zip",
    });
    return blob;
  }

  async download(identity: string) {
    const blob = await this.downloadAsBlob(identity);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${identity}-certificates.zip`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}

export class SourceRepository extends HyphenModel<ISourceRepository> {
  constructor() {
    super("repositories");
  }
}

export class DeviceProfile extends HyphenModel<IDeviceProfile> {
  constructor() {
    super("deviceprofiles");
  }
}
