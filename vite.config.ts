import type { IncomingMessage } from "node:http";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { handleAskRequest } from "./server/ask";
import type { ApiResult } from "./server/gemini";
import { handleReflectRequest } from "./server/reflect";

/** Big enough for a question sent with a few months of entries. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const API_ROUTES: Record<
  string,
  (rawBody: string, apiKey: string | undefined) => Promise<ApiResult>
> = {
  "/api/reflect": handleReflectRequest,
  "/api/ask": handleAskRequest,
};

function readBody(incoming: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    incoming.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Request body too large"));
        incoming.destroy();
        return;
      }
      chunks.push(chunk);
    });
    incoming.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    incoming.on("error", reject);
  });
}

/** Serves the /api routes from the dev server, so the AI key stays on this computer. */
function journalApi(apiKey: string | undefined): Plugin {
  return {
    name: "journal-api",
    configureServer(server) {
      for (const [path, handle] of Object.entries(API_ROUTES)) {
        server.middlewares.use(path, (incoming, outgoing) => {
          const send = (status: number, body: object) => {
            outgoing.statusCode = status;
            outgoing.setHeader("Content-Type", "application/json");
            outgoing.end(JSON.stringify(body));
          };
          if (incoming.method !== "POST") {
            send(405, { error: "Use POST." });
            return;
          }
          readBody(incoming)
            .then((rawBody) => handle(rawBody, apiKey))
            .then((result) => send(result.status, result.body))
            .catch(() => send(413, { error: "That's too much text to send." }));
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  // The "" prefix loads GEMINI_API_KEY for the server only; it is never sent to the browser.
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [journalApi(env.GEMINI_API_KEY)],
  };
});
