/** What is used here of a serial port of the browser. */
export interface Port {
  /** Newer browsers say whether the board is plugged in. */
  readonly connected?: boolean;
  readonly readable: ReadableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
}
export interface Ports extends EventTarget {
  getPorts(): Promise<Port[]>;
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Restarts an ESP32 through two lines of its USB chip. RTS holds the chip in reset, and it runs again once RTS
 * lets go. With DTR on at that moment it would wait for new firmware instead.
 */
export const restart = async (port: Port, wait = sleep) => {
  const reset = async (on: boolean) => {
    await port.setSignals({ requestToSend: on });
    // Some drivers on Windows pass RTS on only together with DTR.
    await port.setSignals({ dataTerminalReady: false });
  };
  await port.setSignals({ dataTerminalReady: false });
  await reset(true);
  // Long enough for a chip with USB of its own as well.
  await wait(200);
  await reset(false);
};

/**
 * Reads what a board says. `ended` tells whether the board went away, rather than somebody calling `stop`.
 * Noise ends a stream but not the connection, for example while a board restarts. The port then has a new stream.
 */
export const listen = (port: Port, onsaid: (bytes: Uint8Array) => void) => {
  let wanted = true;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const ended = (async () => {
    while (wanted && port.readable) {
      reader = port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return wanted;
          onsaid(value);
        }
      } catch (error) {
        if ((error as Error)?.name === "NetworkError") return wanted;
      } finally {
        reader.releaseLock();
      }
    }
    return wanted;
  })();
  return {
    ended,
    stop: async () => {
      wanted = false;
      await reader?.cancel().catch(() => {});
      await ended;
    },
  };
};

export const isThere = async (port: Port, ports: Ports) =>
  port.connected ?? (await ports.getPorts()).includes(port);

/** Waits for a board to be plugged in again. Gives back how to stop waiting. */
export const whenBack = (before: Port, ports: Ports, onback: (port: Port) => void) => {
  const { usbVendorId, usbProductId } = before.getInfo();
  const plugged = ({ target }: Event) => {
    const port = target as unknown as Port;
    const info = port.getInfo?.();
    if (info?.usbVendorId === usbVendorId && info?.usbProductId === usbProductId) onback(port);
  };
  ports.addEventListener("connect", plugged);
  return () => ports.removeEventListener("connect", plugged);
};

/** A port that was just plugged in, or just closed, can need a moment. */
export const openSoon = async (port: Port, baudRate: number, tries = 6, wait = sleep) => {
  for (let left = tries; ; left--) {
    try {
      return await port.open({ baudRate });
    } catch (error) {
      if (left <= 1) throw error;
      await wait(400);
    }
  }
};
