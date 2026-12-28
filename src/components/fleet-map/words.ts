import { t } from "$lib";
import type { State } from "$lib/fleet-map/replay";

const WORDS: Record<State, string> = {
  online: "Online",
  attention: "Needs a look",
  offline: "Offline",
  new: "Never connected",
};
export const stateInWords = (state: State) => t(WORDS[state]);
