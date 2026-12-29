import { HttpMethod } from "@similie/http-connector";
import type {
  FlowCheck,
  FlowDocument,
  IConnection,
  IFlow,
  IFlowVersion,
  Service,
} from "../types";
import { HyphenModel } from "./base";

export class FlowModel extends HyphenModel<IFlow> {
  constructor() {
    super("flows");
  }
  /** What isn't right yet in a drawing, saved or not. */
  public check(document: FlowDocument): Promise<FlowCheck> {
    return this.ask<FlowCheck>("check", HttpMethod.POST, { document });
  }
  /** Runs the draft from now on, or an earlier version. */
  public publish(id: string, version?: string): Promise<IFlow> {
    return this.ask<IFlow>(
      `${id}/publish`,
      HttpMethod.POST,
      version ? { version } : {},
    );
  }
}

export class FlowVersionModel extends HyphenModel<IFlowVersion> {
  constructor() {
    super("flowversions");
  }
}

export class ConnectionModel extends HyphenModel<IConnection> {
  constructor() {
    super("connections");
  }
  /** Secrets go one way: written by their names, and only the names come back. */
  public write(
    values: Partial<Omit<IConnection, "secrets">> & {
      secrets?: Record<string, string | null>;
    },
    id?: string,
  ): Promise<IConnection> {
    return this.put(id, values as unknown as Partial<IConnection>);
  }
  public all() {
    return this.find().sort({ name: "ASC" }).fetch();
  }
  /** The services there are, with what they ask for. */
  public services(): Promise<Service[]> {
    return this.ask<Service[]>("services");
  }
  /** Only an admin lets a connection reach the network of the server. */
  public allowInside(id: string, addresses: string[]): Promise<IConnection> {
    return this.ask<IConnection>(`${id}/inside`, HttpMethod.PUT, { addresses });
  }
}
