import type { PeopleList } from "$lib";
import { listPeople, PEOPLE_LISTS, UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** One page of the people who are here, wait, were invited or are blocked. */
export const GET: RequestHandler = async (event) => {
  if (!(await UserQuery.isAdmin(event))) {
    throw error(401, "Unauthorized");
  }
  const { searchParams } = event.url;
  const list = searchParams.get("list") as PeopleList;
  const page = Number(searchParams.get("page") ?? 1);
  if (
    !PEOPLE_LISTS.includes(list) ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 100_000
  ) {
    throw error(400, "Invalid Request");
  }
  const search = (searchParams.get("search") ?? "").trim().slice(0, 150);
  return json(await listPeople(list, search, page));
};
