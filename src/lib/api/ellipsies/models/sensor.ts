import type { IHighlight, ISensor, ISite } from "../types";
import { HyphenModel } from "./base";

export class SensorModel extends HyphenModel<ISensor> {
  constructor() {
    super("sensors");
  }

  /** On how many devices each sensor is, by its id. */
  public async usage(): Promise<Record<string, number>> {
    const rows = await this.ask<{ sensor: string; devices: number }[]>("usage");
    return Object.fromEntries(rows.map((row) => [row.sensor, row.devices]));
  }
}

export class HighlightModel extends HyphenModel<IHighlight> {
  constructor() {
    super("highlights");
  }
  public all() {
    return this.find().sort({ position: "ASC" }).fetch();
  }
}

export class SiteModel extends HyphenModel<ISite> {
  constructor() {
    super("sites");
  }
  public all() {
    return this.find().sort({ name: "ASC" }).fetch();
  }
}
