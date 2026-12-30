import { Preferences } from "@capacitor/preferences";
import {
  KeychainAccess,
  SecureStorage,
} from "@aparajita/capacitor-secure-storage";
import type { Safe } from "./vault";

/** Everything on this phone that isn't a key. */
export const shelf = {
  async get<T>(key: string): Promise<T | undefined> {
    const { value } = await Preferences.get({ key });
    try {
      return value === null ? undefined : JSON.parse(value);
    } catch {
      return undefined;
    }
  },
  async set(key: string, value: unknown) {
    if (value === undefined) return Preferences.remove({ key });
    return Preferences.set({ key, value: JSON.stringify(value) });
  },
};

/** The keychain of an iPhone, or the keystore of an Android phone. */
export const safe: Safe = {
  // Not getItem(): that one gives it back with the quotes of set() around it.
  get: async (name) =>
    (await SecureStorage.get(name, false, false)) as string | null,
  // Not in a backup, not on another phone, and not while this one is locked.
  set: (name, value) =>
    SecureStorage.set(
      name,
      value,
      false,
      false,
      KeychainAccess.whenUnlockedThisDeviceOnly,
    ),
  remove: (name) => SecureStorage.remove(name, false),
  clear: () => SecureStorage.clear(false),
};
