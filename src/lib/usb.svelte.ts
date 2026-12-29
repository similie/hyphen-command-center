import { longer, type FlashFile, type FlashOptions } from "$lib/flashing";
import { t } from "$lib/i18n";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const why = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** A board on a cable, through the browser's own serial port. */
export class Usb {
  public connecting = $state(false);
  public connected = $state(false);
  public flashing = $state(false);
  public percent = $state<number>();
  public log = $state("");
  public baudRate = $state(115200);

  private port: any = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private reading = false;
  private waiting = "";
  private timer?: ReturnType<typeof setInterval>;

  /** Chrome and Edge on a computer can do this, other browsers can't. */
  public static get possible() {
    return "serial" in navigator;
  }

  public say = (line: string) => {
    this.show();
    const start = this.log && !this.log.endsWith("\n") ? "\n" : "";
    this.log = longer(this.log, `${start}${line}\n`);
  };

  /** What the board prints comes in many small pieces, so it is shown ten times a second. */
  private show = () => {
    if (!this.waiting) return;
    this.log = longer(this.log, this.waiting);
    this.waiting = "";
  };

  public connect = async () => {
    this.connecting = true;
    try {
      const port = await (navigator as any).serial.requestPort({ filters: [] });
      await port.open({ baudRate: this.baudRate });
      this.port = port;
      this.connected = true;
      this.say(t("Connected"));
      void this.read();
      return true;
    } catch (error) {
      console.warn("No serial connection:", error);
      // Somebody closed the browser's list of ports.
      if ((error as Error)?.name === "NotFoundError") return true;
      return false;
    } finally {
      this.connecting = false;
    }
  };

  private read = async () => {
    const reader = this.port?.readable?.getReader();
    if (!reader) return;
    this.reader = reader;
    this.reading = true;
    clearInterval(this.timer);
    this.timer = setInterval(this.show, 100);
    const decoder = new TextDecoder();
    try {
      while (this.reading) {
        const { value, done } = await reader.read();
        if (done) break;
        this.waiting += decoder.decode(value, { stream: true });
      }
    } catch (error) {
      if (this.reading) {
        this.say(t("The board stopped answering: {why}", { values: { why: why(error) } }));
      }
    } finally {
      clearInterval(this.timer);
      this.show();
      reader.releaseLock();
      if (this.reader === reader) this.reader = null;
    }
  };

  private pause = async () => {
    this.reading = false;
    await this.reader?.cancel().catch(() => {});
    // The stream needs a moment to let go of the port.
    await sleep(50);
  };

  private reopen = async () => {
    if (!this.port) return;
    // After a failure it can still be open.
    await this.port.close().catch(() => {});
    await sleep(500);
    try {
      await this.port.open({ baudRate: this.baudRate });
      void this.read();
    } catch (error) {
      console.warn("The serial port did not open again:", error);
      this.say(t("Connect the board again to read what it says."));
      this.connected = false;
      this.port = null;
    }
  };

  /** Gives back whether it worked. The port is free while `files` are being made. */
  public flash = async (
    files: () => Promise<FlashFile[]>,
    options: FlashOptions,
    reason: (error: unknown) => string,
  ) => {
    if (!this.port || this.flashing) return false;
    this.flashing = true;
    this.percent = undefined;
    try {
      await this.pause();
      await this.port.close();
      const parts = await files();
      const sizes = parts.map(({ data }) => data.length);
      const all = sizes.reduce((sum, size) => sum + size, 0);
      this.say(t("Connecting to the chip"));
      const { flashESP32 } = await import("$lib/utils/flash-tools");
      await flashESP32(
        this.port,
        parts,
        $state.snapshot(options),
        (chip) => this.say(chip),
        (file, written, total) => {
          const before = sizes.slice(0, file).reduce((sum, size) => sum + size, 0);
          const share = total ? written / total : 1;
          this.percent = Math.round(((before + share * sizes[file]) / all) * 100);
        },
      );
      this.say(t("The new firmware is on the board. It restarts now."));
      return true;
    } catch (error) {
      console.error("Error flashing over USB:", error);
      this.say(reason(error));
      return false;
    } finally {
      this.flashing = false;
      await this.reopen();
    }
  };

  public disconnect = async () => {
    const port = this.port;
    if (!port || this.flashing) return;
    this.port = null;
    await this.pause();
    try {
      await port.close();
    } catch (error) {
      console.warn("The serial port did not close:", error);
    }
    this.connected = false;
  };
}
