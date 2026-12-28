import { DeviceModel, isUUID, type UUID } from "$lib";
import { UserQuery } from "$lib/server/db/query";
import { error, redirect } from "@sveltejs/kit";

export async function load(event) {
  const sessionUser = await UserQuery.sessionUser(event);
  if (!sessionUser) {
    throw redirect(302, "/signin");
  }
  const { uid } = event.params;
  if (!isUUID(uid)) {
    throw error(404, "Device not found");
  }
  const config = await event.locals.config();
  if (config) {
    UserQuery.applyHyphenApiBase(event, config);
  }
  const api = new DeviceModel();
  const device = await api
    .find({ id: uid as UUID })
    .fetchOne()
    .catch((e: Error) => {
      // This is all the connector tells about an answer of 404.
      if (/not found/i.test(e.message)) return null;
      throw e;
    });
  if (!device) {
    throw error(404, "Device not found");
  }
  return { device: await api.toJson(device) };
}
