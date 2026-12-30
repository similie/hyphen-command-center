import type { Answer } from "./server";
import type { Safe } from "./vault";

type Ask = (
  path: string,
  request: { method: string; body: unknown },
) => Promise<Answer<{ key?: unknown }>>;

const NAME = "pass";
const PATH = "/api/v1/users/phones";
const isKey = (key: unknown): key is string => typeof key === "string" && !!key;

/**
 * What this phone signs in again with by itself, for a month after the last
 * contact. It works once and brings the next one, so it is always read from
 * the secure storage: one that couldn't be kept there was never ours.
 */
export class Pass {
  private readonly safe: Safe;
  private readonly ask: Ask;
  private renewing?: Promise<number>;

  public constructor(safe: Safe, ask: Ask) {
    this.safe = safe;
    this.ask = ask;
  }

  public read = () => this.safe.get(NAME);
  public forget = () => this.safe.remove(NAME);

  /** Right after signing in. An older Command Center doesn't have this. */
  public async get(name: string) {
    const { status, data } = await this.ask(PATH, { method: "POST", body: { name } });
    if (status !== 200 || !isKey(data?.key)) return false;
    await this.safe.set(NAME, data.key);
    return true;
  }

  /**
   * Many can need it at the same moment. One of them asks. 200 is a new
   * session, 401 a no, and anything else says nothing about the key.
   */
  public renew = () =>
    (this.renewing ??= this.next().finally(() => {
      this.renewing = undefined;
    }));

  private async next() {
    const key = await this.read();
    if (!key) return 401;
    const { status, data } = await this.ask(`${PATH}/renew`, {
      method: "POST",
      body: { key },
    });
    if (status === 401) await this.forget();
    if (status !== 200) return status;
    // Something in between answered, such as the page of a hotel's WiFi.
    if (!isKey(data?.key)) return 0;
    // The one before works until this one was used, so nothing is lost when
    // the phone stops here or can't write.
    await this.safe.set(NAME, data.key).catch(() => {});
    return 200;
  }
}

/** What a phone says about itself. People see it in a list of their phones. */
export const phoneName = (agent: string) => {
  const android = /Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/.exec(agent)?.[1];
  if (android && android !== "K") return android;
  return ["iPhone", "iPad", "Android"].find((name) => agent.includes(name)) ?? "Phone";
};
