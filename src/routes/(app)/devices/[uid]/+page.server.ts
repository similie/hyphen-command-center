import { redirect } from "@sveltejs/kit";

/** The sensors had their place on this page before. */
export const load = ({ url, params }) => {
  if (url.searchParams.get("open") === "integrations")
    redirect(308, `/devices/${params.uid}/sensors`);
};
