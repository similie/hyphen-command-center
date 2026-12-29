/** What the app needs from Bluetooth. A phone has it, and so has the practice device. */
export type Nearby = {
  /** How this phone knows it. Not the identity of the device. */
  id: string;
  name: string;
  /** For the pairing code of the next connection. */
  nonce: Uint8Array;
  /** How well this phone hears it, in dBm. Nearer to 0 is closer. */
  strength?: number;
};

export type Heard = {
  frame: (frame: Uint8Array) => void;
  closed: () => void;
};

export type Connection = {
  /** How long a frame can be. */
  size: number;
  write: (frame: Uint8Array) => Promise<void>;
  close: () => Promise<void>;
};

export interface Radio {
  /** Tells about every device it hears, again when its nonce is new. */
  scan: (found: (one: Nearby) => void) => Promise<() => Promise<void>>;
  /**
   * Connects and pairs. The phone asks for the code in a window of its own.
   * Where there is no such window, `askCode` does it.
   */
  connect: (
    id: string,
    heard: Heard,
    askCode: () => Promise<string>,
  ) => Promise<Connection>;
}
