import {
  BiometricAuth,
  BiometryError,
  BiometryErrorType,
} from "@aparajita/capacitor-biometric-auth";
import { Capacitor } from "@capacitor/core";
import { t } from "$lib/i18n";
import { isAwayTooLong } from "./away";

/** Whoever holds this phone shows that it is theirs. */
type Guard = {
  /** Whether this phone has a code to ask for, or also a face or a finger. */
  isSecure: () => Promise<boolean>;
  /** Whether it was them. "none" when there is nothing to ask for any more. */
  ask: () => Promise<boolean | "none">;
};

const NOTHING_THERE = [
  BiometryErrorType.passcodeNotSet,
  BiometryErrorType.noDeviceCredential,
];
const phone: Guard = {
  isSecure: async () => (await BiometricAuth.checkBiometry()).deviceIsSecure,
  ask: async () => {
    try {
      await BiometricAuth.authenticate({
        reason: t("Open Hyphen Field"),
        androidTitle: t("Open Hyphen Field"),
        allowDeviceCredential: true,
      });
      return true;
    } catch (error) {
      const code = error instanceof BiometryError ? error.code : undefined;
      return code && NOTHING_THERE.includes(code) ? "none" : false;
    }
  },
};
/** To build the app with, in a browser. Every first try fails, to see the lock. */
let tries = 0;
const browser: Guard = {
  isSecure: async () => true,
  ask: async () => ++tries % 2 === 0,
};
const guard = Capacitor.isNativePlatform() ? phone : browser;

/** Asks for the face, the finger or the code of the phone. It needs no signal. */
export class Lock {
  /** Until then nothing is on the screen. */
  public decided = $state(false);
  public locked = $state(false);
  public asking = $state(false);
  private leftAt?: number;

  /** Nothing when the phone doesn't say. */
  public isSecure = () => guard.isSecure().catch(() => undefined);

  /** When the app opens, before anything is on the screen. */
  public async start(isSomebodys: boolean) {
    this.locked = isSomebodys && (await this.isSecure()) !== false;
    this.decided = true;
  }

  public open = async () => {
    if (!this.locked || this.asking) return;
    this.asking = true;
    const answer = await guard.ask();
    this.asking = false;
    if (answer) this.locked = false;
  };

  /** Android also says this when it asks for the code of the phone. */
  public left = () => {
    if (!this.asking) this.leftAt = Date.now();
  };

  public async back(isSomebodys: boolean) {
    const away = isAwayTooLong(this.leftAt, Date.now());
    this.leftAt = undefined;
    if (this.locked || this.asking || !away) return;
    await this.start(isSomebodys);
  }
}
