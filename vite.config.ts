import type { IncomingMessage } from "node:http";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { handleReflectRequest, MAX_ENTRY_LENGTH } from "./server/reflect";

const MAX_BODY_BYTES = MAX_ENTRY_LENGTH * 4 + 1024;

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

/** Serves POST /api/reflect from the dev server, so the AI key stays on this computer. */
function reflectApi(apiKey: string | undefined): Plugin {
  return {
    name: "reflect-api",
    configureServer(server) {
      server.middlewares.use("/api/reflect", (incoming, outgoing) => {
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
          .then((rawBody) => handleReflectRequest(rawBody, apiKey))
          .then((result) => send(result.status, result.body))
          .catch(() => send(413, { error: "This entry is too long." }));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // The "" prefix loads GEMINI_API_KEY for the server only; it is never sent to the browser.
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [reflectApi(env.GEMINI_API_KEY)],
  };
});
