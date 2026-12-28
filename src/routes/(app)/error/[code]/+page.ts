import { UserRoles } from "$lib";
import { roleFor } from "$lib/navigation";
import { error, redirect } from "@sveltejs/kit";

const CODES = [400, 401, 403, 404, 500];

/** Where the server sends people for an error. The page is +error.svelte. */
export const load = async ({ params, parent, url }) => {
  const code = Number(params.code);
  const page = url.searchParams.get("for") ?? "";
  // Only pages in the navigation have a role, so this never leaves the site.
  const needed = roleFor(page);
  if (code === 403 && needed !== undefined) {
    const { session } = await parent();
    // Their role changed after they were refused, so it opens now.
    if ((session?.user?.role ?? UserRoles.BLOCKED) >= needed) {
      redirect(303, page);
    }
  }
  return error(CODES.includes(code) ? code : 404, "Error page");
};
