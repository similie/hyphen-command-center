import { t } from "$lib";
import type { State } from "$lib/fleet-map/replay";

export const stateInWords = (state: State) =>
  state === "online"
    ? t("Online")
    : state === "offline"
      ? t("Offline")
      : t("Never connected");
