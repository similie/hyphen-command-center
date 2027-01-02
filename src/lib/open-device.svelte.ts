import {
  CommandDescriptionModel,
  DeviceConfigActionType,
  DeviceConfigModel,
  DeviceModel,
  DeviceRegistration,
  ForwardersModel,
  HeartbeatModel,
  HighlightModel,
  LocalSocket,
  SensorModel,
  SiteModel,
  type ICommandDescription,
  type IDevice,
  type IDeviceConfig,
  type IDeviceRegistration,
  type IForwarders,
  type IHeartbeat,
  type IHighlight,
  type ISensor,
  type ISite,
  type LatestReading,
} from "$lib/api";
import { describe, isNewer } from "$lib/commands";
import { DeviceUpdate } from "$lib/device-update.svelte";
import { readingsOf } from "$lib/highlights";
import { contentOf, kindOf } from "$lib/messages";
import { isNewPlace, type SaidPlace } from "$lib/position";
import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
import { preferences } from "$lib/stores/preferences";
import { zoneFor, zoneOf } from "$lib/time-zones";
import type { FireHoseEvent, SocketMessage } from "$lib/types";
import { getContext, setContext } from "svelte";
import { fromStore } from "svelte/store";

const EVERY = 5000;
/** A message is here a moment before it is stored. */
const stored = () => new Promise((later) => setTimeout(later, 1500));

/** One device and all that its four tabs share. It follows what the device sends. */
export class OpenDevice {
  public device = $state.raw() as IDevice;
  public latest = $state.raw<LatestReading>();
  public highlights = $state.raw<IHighlight[]>([]);
  public library = $state.raw<ISensor[]>([]);
  public sites = $state.raw<ISite[]>([]);
  public heartbeat = $state.raw<IHeartbeat>();
  /** The rest is only for managers. */
  public registration = $state.raw<IDeviceRegistration>();
  public descriptions = $state.raw<ICommandDescription[]>([]);
  /** The newest first. */
  public commands = $state.raw<IDeviceConfig[]>([]);
  public forwarders = $state.raw<IForwarders[]>([]);
  public readonly update: DeviceUpdate;

  private readonly profiles = fromStore(DeviceProfileStore);
  public readonly profile = $derived.by(() =>
    this.profiles.current.find(({ id }) => id === this.device.profile),
  );
  public readonly site = $derived.by(() =>
    this.sites.find(({ id }) => id === this.device.site),
  );
  public readonly zone = $derived.by(() =>
    zoneOf(this.site?.timezone, this.device.tzOffsetHours),
  );
  private readonly prefers = fromStore(preferences);
  /** The zone somebody wants to read times in. `zone` is where the device is. */
  public readonly shownZone = $derived.by(() =>
    zoneFor(this.zone, this.prefers.current.times),
  );
  public readonly sensors = $derived.by(() => this.latest?.sensors ?? []);
  public readonly readings = $derived.by(() =>
    this.latest
      ? readingsOf(this.latest, this.highlights, this.latest.message?.content)
      : [],
  );

  public constructor(
    device: IDevice,
    /** Commands and forwarders can hold what others shouldn't see. */
    public readonly manages: boolean,
  ) {
    this.device = device;
    this.update = new DeviceUpdate(device.identity);
  }
  private get id() {
    return this.device.id;
  }
  private get identity() {
    return this.device.identity;
  }

  /** Until a device has registered, nobody knows what it can do. */
  public offers(name: string) {
    return !this.registration || this.registration.functions.includes(name);
  }
  public descriptionOf(type: DeviceConfigActionType, name: string) {
    return describe(this.descriptions, type, name, this.device.profile);
  }

  public load = async () => {
    const [device, highlights, library, sites] = await Promise.all([
      new DeviceModel().find({ id: this.id } as any).fetchOne(),
      new HighlightModel().all(),
      new SensorModel().find().sort({ name: "ASC" }).limit(EVERY).fetch(),
      new SiteModel().all(),
      this.loadLatest(),
      ...(this.manages
        ? [
            this.loadRegistration(),
            this.loadForwarders(),
            this.loadCommands(),
            new CommandDescriptionModel()
              .all()
              .then((all) => (this.descriptions = all)),
          ]
        : []),
    ]);
    if (device) this.device = device as IDevice;
    this.highlights = highlights;
    this.library = library;
    this.sites = sites;
    return this;
  };
  public loadLatest = async () => {
    const [latest] = await new DeviceModel().latest({ device: String(this.id) });
    this.latest = latest;
  };
  public loadForwarders = async () => {
    this.forwarders = await new ForwardersModel()
      .find()
      .sort({ order: "ASC", createdAt: "ASC" })
      .limit(EVERY)
      .fetch();
  };
  private loadRegistration = async () => {
    this.registration = (await new DeviceRegistration()
      .find({ identity: this.identity })
      .sort({ createdAt: "DESC" })
      .limit(1)
      .fetchOne()) as IDeviceRegistration;
  };
  private loadCommands = async () => {
    this.commands = await new DeviceConfigModel().recent(this.identity);
  };
  public loadHeartbeat = async () => {
    this.heartbeat = (await new HeartbeatModel()
      .find({ device: this.identity })
      .sort({ createdAt: "DESC" })
      .limit(1)
      .fetchOne()) as IHeartbeat;
  };

  public know = (command: IDeviceConfig) => {
    const known = this.commands.find(({ id }) => id === command.id);
    if (known && !isNewer(known, command)) return;
    this.commands = known
      ? this.commands.map((one) => (one === known ? command : one))
      : [command, ...this.commands];
  };
  public give = async (
    actionType: DeviceConfigActionType,
    actionName: string,
    data = "",
    wait = false,
  ) => {
    const { identity } = this;
    const order = { identity, actionType, actionName, data, wait };
    const command = await new DeviceConfigModel().give(order);
    this.know(command);
    return command;
  };
  public cancel = async (id: IDeviceConfig["id"]) => {
    this.know(await new DeviceConfigModel().cancel(id));
  };

  private heard = (event: SocketMessage<FireHoseEvent>) => {
    const { topic, message, device } = event;
    if (device?.lastTouched)
      this.device = { ...this.device, lastTouched: device.lastTouched };
    const kind = kindOf(topic);
    const quietly = (error: unknown) =>
      console.error("Error following a device:", error);
    if (kind === "heartbeat") {
      if (this.heartbeat) stored().then(this.loadHeartbeat).catch(quietly);
      this.place(topic, String(message)).catch(quietly);
    }
    if (kind === "register" && this.manages)
      this.loadRegistration().catch(quietly);
    if (kind !== "reading" || !this.latest) return;
    const at = Date.now();
    const found = contentOf(topic, String(message));
    const receivedAt = new Date(at).toISOString();
    this.latest = { ...this.latest, message: { topic, receivedAt, ...found } };
  };
  /** After a heartbeat that says how looking for its place went. */
  private place = async (topic: string, message: string) => {
    const content = contentOf(topic, message).content as
      | { sys?: { gps?: SaidPlace } }
      | undefined;
    const said = content?.sys?.gps;
    if (!said || (said.found !== false && !isNewPlace(this.device, said))) return;
    await stored();
    const [device] = await Promise.all([
      new DeviceModel().find({ id: this.id } as any).fetchOne(),
      this.loadHeartbeat(),
    ]);
    if (device) this.device = device as IDevice;
  };
  private synced = () => {
    this.loadLatest().catch((error) =>
      console.error("Error reading the sensors:", error),
    );
  };

  /** Gives back how to stop. */
  public follow() {
    const topics = [
      [`device/${this.identity}`, this.heard],
      [`device/${this.identity}/sensors/sync`, this.synced],
      ...(this.manages
        ? [[DeviceConfigModel.getConfigTopic(this.device), this.know]]
        : []),
    ] as [string, (message: any) => void][];
    for (const topic of topics) LocalSocket.instance.listen(...topic);
    const stop = this.manages ? this.update.follow() : undefined;
    return () => {
      stop?.();
      for (const topic of topics) LocalSocket.instance.forget(...topic);
    };
  }
}

const KEY = Symbol("open device");
export const shareDevice = (device: OpenDevice) => setContext(KEY, device);
export const openDevice = () => getContext<OpenDevice>(KEY);
