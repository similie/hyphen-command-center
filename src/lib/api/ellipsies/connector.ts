import { GlobalConnection } from "@similie/model-connect-entities";
import { HTTPConnector } from "@similie/http-connector";
import { AUTHENTICATION_TOKEN_COOKIE } from "../base";
import { PUBLIC_API_URL } from "$env/static/public";
import { browser } from "$app/environment";
import { sendWatched } from "$lib/stores/connection";

/**
 * Pages call the API through Command Center, which adds the session. They
 * can't read the session themselves.
 */
const API_URL = browser
  ? "/api/v2/"
  : PUBLIC_API_URL || "http://localhost:1612/api/v2/";

export class EllipsiesConnector {
  private static _instance: EllipsiesConnector | undefined;
  private readonly connector: HTTPConnector;
  private constructor(private _url: string = API_URL) {
    this.connector = new HTTPConnector(
      this._url,
      true,
      true,
      AUTHENTICATION_TOKEN_COOKIE,
    );
    const http = this.connector["httpConnection"];
    const send = http.send.bind(http);
    http.send = (input: RequestInfo | URL, init?: RequestInit) =>
      sendWatched(input, () => send(input, init));
    GlobalConnection.startInstance(this.connector);
  }

  public static start(url?: string) {
    if (!this._instance) {
      this._instance = new EllipsiesConnector(url);
    }
    return this._instance;
  }

  public static init() {
    if (!this._instance) {
      return this.start();
    }
    return this._instance;
  }

  public set cookieValue(value: string) {
    (GlobalConnection.getInstance().connector as HTTPConnector).cookieValue =
      value;
  }
}
