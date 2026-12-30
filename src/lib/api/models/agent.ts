import type {
  AgentProgram,
  AgentSettings,
  BaseUIDModel,
  ConnectedAgent,
  ListedAgent,
  MadeAgentProgram,
  NewAgent,
  NewAgentProgram,
  UUID,
} from "$lib/types";
import { ApiModel } from "../base";

/** Agents such as Claude that people connected. */
export class AgentApi extends ApiModel<BaseUIDModel> {
  public constructor() {
    super("agents");
  }

  /** Your own, or all of them for whoever manages people. */
  public async all() {
    return this.answer<ListedAgent[]>(await this.get(this.urlSet("")));
  }

  /** The key in the answer can't be read again. */
  public async connect(agent: NewAgent) {
    const results = await this.post(this.urlSet(""), this.parseBody(agent));
    return this.answer<ConnectedAgent>(results);
  }

  /** Its key stays the same. */
  public async change(uid: UUID, settings: AgentSettings) {
    const results = await this.put(this.urlSet(uid), this.parseBody(settings));
    return this.answer<ListedAgent>(results);
  }

  /** Lets the program in that asks with `ask`. The answer is where to go back to. */
  public async letIn(ask: string, settings: NewAgent) {
    const results = await this.post(
      this.urlSet("sign-ins"),
      this.parseBody({ ask, settings }),
    );
    return this.answer<{ to: string }>(results);
  }

  /** The client IDs that people made here. */
  public async programs() {
    return this.answer<AgentProgram[]>(await this.get(this.urlSet("programs")));
  }

  /** The secret in the answer can't be read again. */
  public async makeProgram(program: NewAgentProgram) {
    const results = await this.post(this.urlSet("programs"), this.parseBody(program));
    return this.answer<MadeAgentProgram>(results);
  }

  public async removeProgram(uid: UUID) {
    const url = this.urlSet(`programs/${uid}`);
    return this.answer<{ uid: UUID }>(await this.delete(url, this.parseBody({})));
  }

  public async end(uid: UUID) {
    const results = await this.delete(this.urlSet(uid), this.parseBody({}));
    return this.answer<{ uid: UUID }>(results);
  }
}
