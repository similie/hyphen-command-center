import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.similie.hyphen.commandcenter",
  appName: "Hyphen Field",
  webDir: "dist",
  backgroundColor: "#0b1014",
  // It would write every request to the log of the phone: passwords and keys too.
  loggingBehavior: "none",
};
export default config;
