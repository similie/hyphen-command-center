import type {
  AgentSettings,
  BaseUIDModel,
  ConnectedAgent,
  ListedAgent,
  NewAgent,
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

  public async end(uid: UUID) {
    const results = await this.delete(this.urlSet(uid), this.parseBody({}));
    return this.answer<{ uid: UUID }>(results);
  }
}
