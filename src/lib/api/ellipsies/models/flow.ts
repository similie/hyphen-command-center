import { HttpMethod } from "@similie/http-connector";
import type {
  FlowAnswer,
  FlowCheck,
  FlowDocument,
  FlowLive,
  FlowLogLine,
  FlowLost,
  FlowStart,
  FlowSummary,
  FlowTemplate,
  FlowTrial,
  IConnection,
  IFlow,
  IFlowDelivery,
  IFlowRun,
  IFlowVersion,
  LostChoice,
  PastPeriod,
  Service,
  StoredMessage,
} from "../types";
import { HyphenModel } from "./base";

export class FlowModel extends HyphenModel<IFlow> {
  constructor() {
    super("flows");
  }
  /** Drawings to start from. */
  public templates(): Promise<FlowTemplate[]> {
    return this.ask("templates");
  }
  /** What isn't right yet in the drawing of a flow, saved or not. */
  public check(document: FlowDocument, flow?: string): Promise<FlowCheck> {
    return this.ask<FlowCheck>("check", HttpMethod.POST, { document, flow });
  }
  /** Runs the draft from now on, or an earlier version. */
  public publish(id: string, version?: string): Promise<IFlow> {
    return this.ask<IFlow>(
      `${id}/publish`,
      HttpMethod.POST,
      version ? { version } : {},
    );
  }

  /** Stored messages that this start would get, the newest first. */
  public messages(start: FlowStart, before?: string): Promise<StoredMessage[]> {
    return this.ask("messages", HttpMethod.POST, { start, before });
  }
  /** What every step makes of a message. Nothing is sent. */
  public try(trial: {
    document: FlowDocument;
    message: { stored?: string; device?: string; topic?: string; content?: unknown };
    /** What another system would say, by step. */
    answers?: Record<string, unknown>;
    /** Steps that really may ask it. */
    ask?: string[];
  }): Promise<FlowTrial> {
    return this.ask("try", HttpMethod.POST, trial);
  }

  public live(id: string, hours: number): Promise<FlowLive> {
    return this.ask(`${id}/live?hours=${hours}`);
  }
  /** What came back for the last messages that a step sent. */
  public answers(id: string, step: string): Promise<FlowAnswer[]> {
    return this.ask(`${id}/answers?${new URLSearchParams({ step })}`);
  }
  /** What the steps wrote down, or one of them. */
  public log(id: string, step?: string): Promise<FlowLogLine[]> {
    return this.ask(`${id}/log?${new URLSearchParams(step ? { step } : {})}`);
  }
  /** The last 24 hours of every flow, by its id. */
  public allLive(): Promise<Record<string, FlowSummary>> {
    return this.ask("live");
  }

  /** What didn't arrive, a page at a time. */
  public lost(
    of: { flow?: string; step?: string },
    after?: FlowLost,
  ): Promise<{ lost: FlowLost[]; more: boolean }> {
    const query = new URLSearchParams({
      ...(of.flow && { flow: of.flow }),
      ...(of.step && { step: of.step }),
      ...(after && { before: `${after.at},${after.id}` }),
    });
    return this.ask(`lost?${query}`);
  }
  /** They go on where they stopped. `anew` went through a flow that was changed before that. */
  public again(
    which: LostChoice,
  ): Promise<{ count: number; anew: number; left: number }> {
    return this.ask("again", HttpMethod.POST, which);
  }
  public drop(which: LostChoice): Promise<{ count: number }> {
    return this.ask("drop", HttpMethod.POST, which);
  }

  public countPast(
    id: string,
    period: PastPeriod,
  ): Promise<{ messages: number; devices: number; most: number; days: number }> {
    return this.ask(`${id}/past/count`, HttpMethod.POST, period);
  }
  public sendPast(id: string, period: PastPeriod): Promise<{ messages: number }> {
    return this.ask(`${id}/past`, HttpMethod.POST, period);
  }
  public stopPast(id: string, past: string): Promise<{ stopped: number }> {
    return this.ask(`${id}/past/stop`, HttpMethod.POST, { past });
  }
}

export class FlowRunModel extends HyphenModel<IFlowRun> {
  constructor() {
    super("flowruns");
  }
}
export class FlowDeliveryModel extends HyphenModel<IFlowDelivery> {
  constructor() {
    super("flowdeliveries");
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
