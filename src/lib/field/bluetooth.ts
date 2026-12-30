import { MAX_FRAME } from "./frames.ts";
import { FieldError } from "./link.ts";
import { nonceIn } from "./pairing.ts";
import type { Radio } from "./radio.ts";

/** The addresses in docs/bluetooth.md of HyphenOS. */
export const SERVICE = "0b66ce74-8b25-4738-bd70-74ba043a632b";
export const TO_DEVICE = "0b66ce75-8b25-4738-bd70-74ba043a632b";
export const FROM_DEVICE = "0b66ce76-8b25-4738-bd70-74ba043a632b";
const NO_COMPANY = 0xffff;
/** Bluetooth without an agreement about the size. */
const SMALLEST_MTU = 23;

type Wait = { timeout?: number };
/** What this uses of BleClient in @capacitor-community/bluetooth-le. */
export type Client = {
  initialize: (options: { androidNeverForLocation: boolean }) => Promise<void>;
  isEnabled: () => Promise<boolean>;
  requestLEScan: (
    options: { services: string[]; allowDuplicates: boolean; scanMode: number },
    found: (result: {
      device: { deviceId: string; name?: string };
      localName?: string;
      rssi?: number;
      manufacturerData?: Record<string, DataView>;
    }) => void,
  ) => Promise<void>;
  stopLEScan: () => Promise<void>;
  connect: (id: string, closed: () => void, wait: Wait) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
  getMtu: (id: string) => Promise<number>;
  startNotifications: (
    id: string,
    service: string,
    characteristic: string,
    heard: (value: DataView) => void,
    wait: Wait,
  ) => Promise<void>;
  write: (
    id: string,
    service: string,
    characteristic: string,
    value: DataView,
    wait: Wait,
  ) => Promise<void>;
};

const bytesOf = ({ buffer, byteOffset, byteLength }: DataView) =>
  new Uint8Array(buffer, byteOffset, byteLength).slice();

/** Android's SCAN_MODE_LOW_LATENCY: someone stands next to it and waits. */
const FAST = 2;

/** The Bluetooth of this phone. */
export const bluetooth = (client: Client): Radio => ({
  scan: async (found) => {
    await client.initialize({ androidNeverForLocation: true });
    if (!(await client.isEnabled())) throw new FieldError("bluetooth_off");
    await client.requestLEScan(
      // Again and again, because the nonce is new after every connection.
      { services: [SERVICE], allowDuplicates: true, scanMode: FAST },
      ({ device, localName, rssi, manufacturerData }) => {
        const data = manufacturerData?.[NO_COMPANY];
        const nonce = data && nonceIn(NO_COMPANY, bytesOf(data));
        const name = localName ?? device.name;
        // The name and the nonce come in a second message, a moment later.
        if (!nonce || !name) return;
        found({ id: device.deviceId, name, nonce, strength: rssi });
      },
    );
    return () => client.stopLEScan();
  },

  connect: async (id, heard) => {
    let open = true;
    await client.connect(
      id,
      () => {
        open = false;
        heard.closed();
      },
      { timeout: 15_000 },
    );
    try {
      // This is locked until the phone is paired, so the phone asks for the
      // code here. Bluetooth gives up after 30 seconds by itself.
      await client.startNotifications(
        id,
        SERVICE,
        FROM_DEVICE,
        (value) => heard.frame(bytesOf(value)),
        { timeout: 40_000 },
      );
      if (!open) throw new Error("Not connected");
      const mtu = await client.getMtu(id).catch(() => SMALLEST_MTU);
      return {
        size: Math.min(Math.max(mtu, SMALLEST_MTU) - 3, MAX_FRAME),
        write: (frame) =>
          client.write(
            id,
            SERVICE,
            TO_DEVICE,
            new DataView(frame.buffer, frame.byteOffset, frame.byteLength),
            { timeout: 10_000 },
          ),
        close: () => client.disconnect(id),
      };
    } catch (error) {
      await client.disconnect(id).catch(() => {});
      throw error;
    }
  },
});
