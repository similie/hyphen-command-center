// Stands in for the API, on the address the test app sends its calls to.
import { createServer } from "node:http";
import { stack } from "./app.mjs";

/** Answers with `answer(req, res)` and remembers every request. */
export const pretendApi = async (answer = (req, res) => res.setHeader("content-type", "application/json").end("[]")) => {
  const calls = [];
  const server = createServer(async (req, res) => {
    const parts = [];
    for await (const part of req) parts.push(part);
    const bytes = Buffer.concat(parts);
    const call = { method: req.method, url: req.url, headers: req.headers, body: bytes.toString(), bytes, res };
    calls.push(call);
    await answer(req, res, call);
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(new URL(stack.api).port, "127.0.0.1", resolve));
  return {
    calls,
    close: () => new Promise((resolve) => (server.close(resolve), server.closeAllConnections())),
  };
};
