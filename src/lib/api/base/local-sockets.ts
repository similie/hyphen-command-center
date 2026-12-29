import { WebSocketClient } from "./sockets";

export class LocalSocket extends WebSocketClient {
  private static _instance: LocalSocket;
  private constructor() {
    super();
  }

  public static get instance() {
    if (!this._instance) {
      this._instance = new LocalSocket();
    }
    return this._instance;
  }
}
