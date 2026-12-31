import type { AppSettings, AppWithKey, BaseUIDModel, ListedApp, NewApp, UUID } from "$lib/types";
import { ApiModel } from "../base";

/** Programs with a key. Only an admin gets an answer. */
export class AppApi extends ApiModel<BaseUIDModel> {
  public constructor() {
    super("apps");
  }

  public async all() {
    return this.answer<ListedApp[]>(await this.get(this.urlSet("")));
  }

  /** The key in the answer can't be read again. */
  public async make(app: NewApp) {
    const results = await this.post(this.urlSet(""), this.parseBody(app));
    return this.answer<AppWithKey>(results);
  }

  /** Its key stays the same. */
  public async change(uid: UUID, settings: AppSettings) {
    const results = await this.put(this.urlSet(uid), this.parseBody(settings));
    return this.answer<ListedApp>(results);
  }

  /** The old key stops at once. */
  public async renew(uid: UUID, days: number | null) {
    const results = await this.post(this.urlSet(`${uid}/key`), this.parseBody({ days }));
    return this.answer<AppWithKey>(results);
  }

  public async pause(uid: UUID, paused: boolean) {
    const results = await this.put(this.urlSet(`${uid}/paused`), this.parseBody({ paused }));
    return this.answer<ListedApp>(results);
  }

  public async pauseAll() {
    return this.answer<ListedApp[]>(await this.post(this.urlSet("stop"), this.parseBody({})));
  }

  public async end(uid: UUID) {
    const results = await this.delete(this.urlSet(uid), this.parseBody({}));
    return this.answer<{ uid: UUID }>(results);
  }
}
