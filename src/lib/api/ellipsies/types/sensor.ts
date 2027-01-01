import { type IEntity, type UUID } from "@similie/model-connect-entities";

export enum SensorType {
  GENERIC = "generic",
  SDI_12 = "sdi-12",
  ANALOG = "analog",
  DIGITAL = "digital",
  I2C = "i2c",
  SPI = "spi",
  UART = "uart",
}

export const SensorTypeName: Record<SensorType, string> = {
  [SensorType.GENERIC]: "Generic",
  [SensorType.SDI_12]: "SDI-12",
  [SensorType.ANALOG]: "Analog",
  [SensorType.DIGITAL]: "Digital",
  [SensorType.I2C]: "I2C",
  [SensorType.SPI]: "SPI",
  [SensorType.UART]: "UART",
};

export interface ISensor extends IEntity {
  name: string;
  identity: string;
  description?: string;
  pins: string[];
  meta: Record<string, any>;
  max: number;
  sensorType: SensorType;
  avatar?: UUID;
}

export interface ISite extends IEntity {
  name: string;
  /** An IANA name, such as "America/Bogota". */
  timezone: string;
  notes?: string | null;
}

export type HighlightDisplay = "line" | "bar" | "number";
/** What a highlight is for a longer time: how high it was, or how much came together. */
export type OverTime = "average" | "total";

/** Where a highlight comes from: one device profile or one sensor. */
export type HighlightSource = {
  profile?: string;
  sensor?: string;
  key: string;
  label?: string;
  scale?: number;
  offset?: number;
  ask?: string;
  noReading?: (number | string)[];
};

/** Something the fleet measures, as people set it up. */
export interface IHighlight extends IEntity {
  name: string;
  unit: string;
  decimals: number;
  show: HighlightDisplay;
  overTime: OverTime;
  position: number;
  /** Offered on the map, estimated between the devices that measure it. */
  onMap: boolean;
  sources: HighlightSource[];
}

export type SensorSetting = {
  key: string;
  nickname: string | null;
  overrides: Record<
    string,
    {
      show?: HighlightDisplay | "hidden";
      label?: string;
      scale?: number;
      offset?: number;
    }
  >;
};
