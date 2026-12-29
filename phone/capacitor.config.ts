import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.similie.hyphen.commandcenter",
  appName: "Hyphen Field",
  webDir: "dist",
  backgroundColor: "#0b1014",
  // The log of a phone is no place for what people type.
  loggingBehavior: "debug",
};
export default config;
