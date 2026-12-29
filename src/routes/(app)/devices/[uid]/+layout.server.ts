import { isUUID, type IDevice } from "$lib";
import { readApi } from "$lib/server";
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
  const device: IDevice | null = await readApi(event, `devices/${uid}`);
  if (!device) {
    throw error(404, "Device not found");
  }
  return { device };
}
