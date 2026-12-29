import { AUTHENTICATION_TOKEN_COOKIE } from "./session-cookie";
import fetch from "isomorphic-fetch";
import { HttpMethod } from "$lib/types/api";
import { sendWatched } from "$lib/stores/connection";
export class HttpConnection {
  public readonly CorsHeader: Partial<RequestInit> = {
    mode: "cors",
    headers: {
      "Access-Control-Allow-Origin": "*",
    },
  };
  private _cors: boolean;
  public constructor(cors = true) {
    this._cors = cors;
  }
  /**
   * @returns {boolean}
   */
  public get cors() {
    return this._cors;
  }
  /**
   * @param {boolean} cors
   */
  public set cors(cors) {
    this._cors = cors;
  }

  public get fetch() {
    return fetch;
  }

  /**
   * @public
   * @name appendCorsToConfig
   * @description allows us to append the cors header to the
   *   request config
   * @param {RequestInit} config
   * @returns{RequestInit}
   */
  public appendCorsToConfig(config: RequestInit = {}): RequestInit {
    const configHeaders = config.headers || {
      "Content-Type": "application/json",
    };
    const corsHeaders = this.CorsHeader.headers;
    let sendHeaders: HeadersInit = { ...configHeaders };
    if (this.cors) {
      sendHeaders = {
        ...corsHeaders,
        ...sendHeaders,
      };
    }
    const requestInit = {
      ...config,
      headers: sendHeaders,
    };

    if (this.cors) {
      requestInit.mode = this.CorsHeader.mode;
    }
    return requestInit;
  }
  /**
   * @public
   * @name send
   * @description a generic send for the an http request
   * @param {RequestInfo | URL} input
   * @param {RequestInit} init
   * @returns {Promise<Response>}
   */
  public send(input: RequestInfo | URL, init: RequestInit = {}) {
    const config = this.appendCorsToConfig(init);
    return sendWatched(input, () => fetch(input, config));
  }
  /**
   * @public
   * @name get
   * @description a generic send for the an http request
   * @param {RequestInfo | URL} input
   * @param {RequestInit?} init
   * @returns {Promise<Response>}
   */
  public get(input: RequestInfo | URL, init: RequestInit = {}) {
    init.method = HttpMethod.GET;
    return this.send(input, init);
  }
  /**
   * @public
   * @name delete
   * @description a generic send for the an http request
   * @param {RequestInfo | URL} input
   * @param {RequestInit?} init
   * @returns {Promise<Response>}
   */
  public delete(input: RequestInfo | URL, init: RequestInit = {}) {
    init.method = HttpMethod.DELETE;
    return this.send(input, init);
  }

  public patch(input: RequestInfo | URL, init: RequestInit = {}) {
    init.method = HttpMethod.PATCH;
    return this.send(input, init);
  }
  /**
   * @public
   * @name put
   * @description a generic send for the an http request
   * @param {RequestInfo | URL} input
   * @param {RequestInit?} init
   * @returns {Promise<Response>}
   */
  public put(input: RequestInfo | URL, init: RequestInit = {}) {
    init.method = HttpMethod.PUT;
    return this.send(input, init);
  }
  /**
   * @public
   * @name post
   * @description a generic send for the an http request
   * @param {RequestInfo | URL} input
   * @param {RequestInit?} init
   * @returns {Promise<Response>}
   */
  public post(input: RequestInfo | URL, init: RequestInit = {}) {
    init.method = HttpMethod.POST;
    return this.send(input, init);
  }
}

export { AUTHENTICATION_TOKEN_COOKIE };
