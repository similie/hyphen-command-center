import { type IEntity, type UUID } from "@similie/model-connect-entities";
import type { SaidPlace } from "../../../position";
import type { SensorSetting } from "./sensor";
export interface IDevice extends IEntity {
  name: string;
  identity: string;
  owner?: UUID;
  assignedIdentity?: string;
  notes: string;
  meta: Record<string, any>;
  lat?: number;
  lng?: number;
  /** In metres above the sea. */
  elevation?: number | null;
  lastTouched?: Date;
  profile?: UUID;
  site?: string | null;
  tzOffsetHours: number | null;
}

/** The last reading of a device as it was sent, and what helps to read it. */
export type LatestReading = {
  device: IDevice;
  sensors: { key: string; sensor: string }[];
  settings: SensorSetting[];
  message:
    | ({ topic: string; receivedAt: string } & ReadingContent)
    | null;
};
type ReadingContent = {
  content: unknown;
  /** The device says that nobody should act on it, such as after a repair. */
  maintenance?: boolean;
};

export type DayOfReadings = {
  from: number;
  to: number;
  /** False when there were too many, and only the newest are here. */
  complete: boolean;
  /** Oldest first. */
  messages: ({ at: number } & ReadingContent)[];
};

/** The last 24 hours of the fleet, at every half hour. The last one is now. */
export type Replay<T> = {
  moments: number[];
  /** By the id of the device, one for each moment. */
  devices: Record<string, (T | null)[]>;
};
export type Measured = {
  /** Seconds since the device sent it. */
  ago: number;
  values: Record<string, unknown>;
};

export const ConnectionTypeNames = {
  "0": "WiFi Preferred",
  "1": "Cellular Preferred",
  "2": "WiFi Only",
  "3": "Cellular Only",
  "4": "None",
};

export type WeekStreamCount = {
  week_start_date: string;
  week_label: string;
  date: string;
  weekday_name: string;
  stream_count: number;
};

export type DeviceTypeCount = {
  profile_id: string;
  profile_name: string;
  device_count: number;
};

export interface DeviceStatistics {
  totalDevices: number;
  offlineDevices: number;
  onlineDevices: number;
  deviceTypeCount: DeviceTypeCount[];
  deviceWeeklyCounts: WeekStreamCount[];
}

export enum DeviceConfigEnum {
  ERROR = -1,
  WAITING = 0,
  RESOLVED = 1,
  CANCELED = 2,
  EXPIRED = 3,
}

export enum DeviceConfigActionType {
  FUNCTION = "Function",
  VARIABLE = "Variable",
}

export interface IDeviceConfig extends IEntity {
  identity: string;
  state: DeviceConfigEnum;
  topic: string;
  /** Null when it holds a password. */
  data: string | null;
  /** What the device answered. */
  value?: string | null;
  actionName: string;
  actionType: DeviceConfigActionType;
  user?: UUID;
  meta: CommandMeta;
  noNullify: boolean;
  /** Null until it was sent. */
  sentAt: string | null;
  sentCount: number;
}

/** What is known about one command. The API keeps it up to date. */
export type CommandMeta = {
  /** Sent again after the next message, until it is answered. */
  repeat?: boolean;
  secret?: boolean;
  /** Not sent after this moment. */
  until?: string;
  /** Without an answer by then, nobody knows whether it worked. */
  answerBy?: string;
  /** Somebody described what its answers mean. */
  described?: boolean;
  /** Why the device refused it. */
  reason?: string;
  /** The agent that gave it, for the person in `user`. */
  agent?: { id: string; name: string };
  /** The app that gave it. Then there is no person. */
  app?: { id: string; name: string };
};

/** What to type for a function, or how to read a variable. */
export type CommandInput = {
  kind: "none" | "number" | "choice" | "text";
  min?: number;
  max?: number;
  whole?: boolean;
  unit?: string;
  choices?: { value: string; label: string }[];
  hint?: string;
  secret?: boolean;
};

/** What agents may do with it: use it, use it once a person approved, or nothing. */
export type ForAgents = "safe" | "ask" | "never";

/** What a function or variable does, and what its answers mean. */
export interface ICommandDescription extends IEntity {
  type: DeviceConfigActionType;
  /** As the device registers it. "level*" is every name that starts so. */
  name: string;
  /** Empty is for every device. */
  profile?: string | null;
  description?: string | null;
  input: CommandInput;
  /** Answers that mean the device didn't do it. */
  refusals: { answer: string; reason?: string }[];
  repeat: boolean;
  confirm?: string | null;
  /** False when another page takes care of it. */
  listed: boolean;
  agents: ForAgents;
}
export type IPv4 = `${number}.${number}.${number}.${number}`;

export interface IHeartbeat extends IEntity {
  device: string;
  date: Date | number;
  network?: {
    ssid: string;
    bssid: string;
    rssi: number;
    channel: number;
    encryp: number;
    l_ip: IPv4;
    g_ip: IPv4;
    mask: IPv4;
    dns1: IPv4;
    dns2: IPv4;
  };
  cell?: {
    IMEI: string;
    IMSI: string;
    l_ip: IPv4;
    op: string;
    prov: string;
    n_mode: number;
    sig_q: number;
    ccid: string;
    cell: string;
    modem: string;
    temp: number;
  };
  sys: {
    free: number;
    mem: number;
    up: string;
    v: string;
    /** Its settings are kept beside its firmware. From HyphenOS 0.2.0. */
    own?: boolean;
    /** It only takes signed firmware over the air. */
    signed?: boolean;
    /** How it went with the last new settings. */
    set?: string;
    /** What its modem gets, also while it is on WiFi. */
    apn?: string;
    /** What it found out, when somebody asked where it is. */
    gps?: SaidPlace;
  };
  pow: { bat: number; current: number; solar_v: number; v_cel: number };
}
export interface IDeviceRegistration extends IEntity {
  identity: string;
  functionCount: number;
  variableCount: number;
  functions: string[];
  variables: string[];
  meta: Record<string, any>;
}

export interface IDeviceStream extends IEntity {
  device: string;
  topic: string;
  payload: Buffer | { type: string; data: number[] };
}

export interface IDeviceCertificate extends IEntity {
  identity: string;
  cert: string;
  key: string;
  ca: string;
}

export interface ISourceRepository extends IEntity {
  name: string;
  url: string;
  sshKey: string;
  branch: string;
  containerName: string;
  buildPath: string;
  meta: Record<string, any>;
}
export interface IDeviceProfile extends IEntity {
  name: string;
  avatar: UUID;
  script: string;
  offline: number;
  defConfigSchema: Record<string, any>;
  configSchema: Record<string, any>;
  partitions: { address: number; type: string }[];
  repository: UUID;
  cloudFlash: boolean;
  /** The most sensors a device can hold. Empty is no limit. */
  sensorLimit?: number | null;
  /** When something counts as a problem, where that isn't the normal limit. */
  problems?: ProblemLimits;
  /** The kind of board when its devices get the finished firmware. Empty is an own build. */
  firmware?: string | null;
}

export type ProblemKind =
  | "offline"
  | "battery"
  | "no_reading"
  | "signal"
  | "rolled_back";
type ProblemSwitch = { on?: boolean };
/** Which parameter of a message holds the value, and its unit. */
type ProblemPlace = { key?: string; unit?: string };
export type ProblemLimits = {
  offline?: ProblemSwitch;
  battery?: ProblemSwitch & ProblemPlace & { below?: number; until?: number };
  no_reading?: ProblemSwitch & { times?: number };
  signal?: ProblemSwitch & ProblemPlace & { below?: number; minutes?: number };
  rolled_back?: ProblemSwitch;
};

/** Something that stops a device from doing its job. Never about what it measures. */
export interface IDeviceProblem {
  id: string;
  device: string;
  kind: ProblemKind;
  /** Which sensor, if it is about one. */
  sensor: string;
  detail: {
    /** No unit means the usual scale: a percentage, or a signal of 31. */
    value?: number;
    below?: number;
    unit?: string;
    solar?: number;
    battery?: number;
    batteryUnit?: string;
    name?: string;
    readings?: string[];
    build?: string;
    running?: string;
    again?: number;
    together?: boolean;
  };
  startedAt: string;
  endedAt: string | null;
  takenBy: string | null;
  takenName: string | null;
  takenAt: string | null;
}

export interface IForwardMap extends IEntity {
  name: string;
  description?: string;
  values: Record<string, string>;
}
