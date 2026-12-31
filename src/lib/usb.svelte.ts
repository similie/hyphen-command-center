import { longer, type FlashFile, type FlashOptions } from "$lib/flashing";
import { t } from "$lib/i18n";
import { isThere, listen, openSoon, restart, sleep, whenBack, type Port, type Ports } from "$lib/serial";

const ports = () => (navigator as unknown as { serial: Ports }).serial;

/** A board on a cable, through the browser's own serial port. */
export class Usb {
  public connecting = $state(false);
  public connected = $state(false);
  /** The cable was pulled. It goes on by itself when the board is back. */
  public away = $state(false);
  public flashing = $state(false);
  public restarting = $state(false);
  public percent = $state<number>();
  public log = $state("");
  public baudRate = $state(115200);

  private port: Port | null = null;
  private listening?: ReturnType<typeof listen>;
  private stopWaiting?: () => void;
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
      // The board can come back by itself while the browser's list of ports is open.
      if (port === this.port && !this.away) return true;
      await port.open({ baudRate: this.baudRate });
      this.use(port);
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

  private use = (port: Port) => {
    this.stopWaiting?.();
    this.port = port;
    this.connected = true;
    this.away = false;
    this.say(t("Connected"));
    void this.read(port);
  };

  private read = async (port: Port) => {
    clearInterval(this.timer);
    const timer = (this.timer = setInterval(this.show, 100));
    const decoder = new TextDecoder();
    const listening = (this.listening = listen(port, (bytes) => {
      this.waiting += decoder.decode(bytes, { stream: true });
    }));
    const gone = await listening.ended;
    clearInterval(timer);
    this.show();
    if (gone && this.port === port) await this.lost(port);
  };

  private pause = async () => {
    await this.listening?.stop();
    // The stream needs a moment to let go of the port.
    await sleep(50);
  };

  private lost = async (port: Port) => {
    await port.close().catch(() => {});
    if (this.port !== port) return;
    this.away = true;
    this.say(t("The board is not on the cable any more. Plug it in again, and this goes on by itself."));
    let opening = false;
    this.stopWaiting?.();
    this.stopWaiting = whenBack(port, ports(), async (back) => {
      if (opening) return;
      opening = true;
      try {
        await openSoon(back, this.baudRate);
        // Somebody may have disconnected or chosen a port meanwhile.
        if (this.away && this.port === port) this.use(back);
        else if (this.port !== back) await back.close();
      } catch (error) {
        console.warn("The board is back, but its port did not open:", error);
      } finally {
        opening = false;
      }
    });
  };

  private reopen = async () => {
    const port = this.port;
    if (!port) return;
    // After a failure it can still be open.
    await port.close().catch(() => {});
    await sleep(500);
    try {
      await openSoon(port, this.baudRate, 3);
      void this.read(port);
    } catch (error) {
      if (!(await isThere(port, ports()))) return this.lost(port);
      console.warn("The serial port did not open again:", error);
      this.say(t("Connect the board again to read what it says."));
      this.connected = false;
      this.port = null;
    }
  };

  /** Also ends the program that writes firmware, in which the chip stays otherwise. */
  public restart = async () => {
    if (!this.port || this.away || this.flashing || this.restarting) return;
    this.restarting = true;
    this.say(t("The board restarts"));
    try {
      await restart(this.port);
    } catch (error) {
      console.warn("The board did not restart:", error);
      this.say(t("It did not restart. Press its reset button, or pull the cable and plug it in again."));
    } finally {
      this.restarting = false;
    }
  };

  /** Gives back whether it worked. The port is free while `files` are being made. */
  public flash = async (
    files: () => Promise<FlashFile[]>,
    options: FlashOptions,
    reason: (error: unknown) => string,
  ) => {
    if (!this.port || this.away || this.flashing) return false;
    const port = this.port;
    let reached = false;
    this.flashing = true;
    this.percent = undefined;
    try {
      await this.pause();
      await port.close();
      const parts = await files();
      const sizes = parts.map(({ data }) => data.length);
      const all = sizes.reduce((sum, size) => sum + size, 0);
      this.say(t("Connecting to the chip"));
      const { flashESP32 } = await import("$lib/utils/flash-tools");
      reached = true;
      await flashESP32(
        port,
        parts,
        $state.snapshot(options),
        (chip) => this.say(chip),
        (file, written, total) => {
          const before = sizes.slice(0, file).reduce((sum, size) => sum + size, 0);
          const share = total ? written / total : 1;
          this.percent = Math.round(((before + share * sizes[file]) / all) * 100);
        },
      );
      this.say(t("The new firmware is on the board"));
      return true;
    } catch (error) {
      console.error("Error flashing over USB:", error);
      this.say(reason(error));
      return false;
    } finally {
      await this.reopen();
      this.flashing = false;
      // After a failure too: the chip is still in the program that writes. A build that failed never reached it.
      if (reached) await this.restart();
    }
  };

  public disconnect = async () => {
    const port = this.port;
    if (!port || this.flashing) return;
    this.port = null;
    this.stopWaiting?.();
    await this.pause();
    try {
      if (!this.away) await port.close();
    } catch (error) {
      console.warn("The serial port did not close:", error);
    }
    this.connected = false;
    this.away = false;
  };
}
