import { json, type RequestHandler } from "@sveltejs/kit";

/** Programs look here for what a server can do. They can't read our pages, so this says no. */
export const GET: RequestHandler = () =>
  json({ message: "Not Found" }, { status: 404 });
