import { HttpMethod } from "@similie/http-connector";
import type { AgentCall, AgentRules } from "../types";
import { HyphenModel } from "./base";

/** What the API holds agents to, and what they did. The connections are in AgentApi. */
export class AgentRulesModel extends HyphenModel<any> {
  constructor() {
    super("agents");
  }
  public rules(): Promise<AgentRules> {
    return this.ask("rules");
  }
  public change(rules: Partial<AgentRules>): Promise<AgentRules> {
    return this.ask("rules", HttpMethod.PUT, rules);
  }
  /** All of them, at once. */
  public stop(): Promise<AgentRules> {
    return this.ask("stop", HttpMethod.POST, {});
  }
  /** What one did, the newest first. */
  public calls(id: string, before?: string): Promise<{ calls: AgentCall[]; more: boolean }> {
    return this.ask(`${id}/calls?${new URLSearchParams(before ? { before } : {})}`);
  }
}
