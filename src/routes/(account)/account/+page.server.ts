import { LicenseAgreementQuery } from "$lib/server/db/query";
export async function load(event) {
  const lq = new LicenseAgreementQuery();
  try {
    const config = await event.locals.config();
    if (!config) {
      return {};
    }
    const licenseAgreement = await lq.mostRecent(config);

    return { licenseAgreement };
  } catch {
    return { error: "Could not load license agreement" };
  }
}
