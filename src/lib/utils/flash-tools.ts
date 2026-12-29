import { ESPLoader, Transport, type LoaderOptions } from "esptool-js";
import type { FlashFile, FlashOptions } from "$lib/flashing";

/** Writes files to an ESP32 on a serial port that is closed, and restarts it. */
export const flashESP32 = async (
  port: any,
  files: FlashFile[],
  { baudRate, ...options }: FlashOptions,
  onconnect: (chip: string) => void,
  onprogress: (file: number, written: number, total: number) => void,
) => {
  const transport = new Transport(port, false);
  const loader = new ESPLoader({
    transport,
    baudrate: baudRate,
    romBaudrate: 115200,
    terminal: { clean() {}, writeLine() {}, write() {} },
  } as LoaderOptions);
  try {
    onconnect(await loader.main());
    await loader.writeFlash({
      fileArray: files,
      ...options,
      compress: true,
      reportProgress: onprogress,
    } as Parameters<ESPLoader["writeFlash"]>[0]);
    await loader
      .after("hard_reset")
      .catch((error) => console.warn("The board did not restart:", error));
  } finally {
    // Otherwise the port stays taken until the page is closed.
    await transport
      .disconnect()
      .catch((error) => console.warn("The port was not released:", error));
  }
};
