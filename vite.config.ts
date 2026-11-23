import type { IncomingMessage } from "node:http";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { handleAnalyzeRequest } from "./server/analysis";
import { handleEarningsRequest } from "./server/earnings";
import { handleEarningsMovesRequest } from "./server/earningsMoves";
import { handleMarketCapsRequest } from "./server/marketCaps";
import { handleMoversRequest } from "./server/movers";
import { handleStockInfoRequest } from "./server/stockInfo";
import {
  handleChartRequest,
  handleQuotesRequest,
  type RouteResult,
} from "./server/marketData";
import { handleNewsRequest, handleScoreNewsRequest } from "./server/news";
import { handleOptionsRequest } from "./server/options";
import { MAX_BODY_BYTES } from "./server/vercelRoute";

/** The same routes Vercel serves from api/, run inside the dev server. */
const GET_ROUTES: Record<
  string,
  (params: URLSearchParams) => Promise<RouteResult>
> = {
  "/api/chart": handleChartRequest,
  "/api/quotes": handleQuotesRequest,
  "/api/options": handleOptionsRequest,
  "/api/news": handleNewsRequest,
  "/api/earnings": (params) => handleEarningsRequest(params),
  "/api/earnings-moves": (params) => handleEarningsMovesRequest(params),
  "/api/market-caps": (params) => handleMarketCapsRequest(params),
  "/api/movers": () => handleMoversRequest(),
  "/api/stock-info": (params) => handleStockInfoRequest(params),
};

const POST_ROUTES: Record<
  string,
  (rawBody: string, apiKey: string | undefined) => Promise<RouteResult>
> = {
  "/api/analyze": handleAnalyzeRequest,
  "/api/score-news": handleScoreNewsRequest,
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

function marketApi(apiKey: string | undefined): Plugin {
  return {
    name: "market-api",
    configureServer(server) {
      for (const [path, handle] of Object.entries(GET_ROUTES)) {
        server.middlewares.use(path, (incoming, outgoing) => {
          const params = new URL(incoming.url ?? "/", "http://localhost")
            .searchParams;
          handle(params).then((result) => {
            outgoing.statusCode = result.status;
            outgoing.setHeader("Content-Type", "application/json");
            outgoing.end(JSON.stringify(result.body));
          });
        });
      }
      for (const [path, handle] of Object.entries(POST_ROUTES)) {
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
            .catch(() => send(413, { error: "That's too much to send." }));
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  // The "" prefix loads GEMINI_API_KEY for the server only; it is never sent to the browser.
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [marketApi(env.GEMINI_API_KEY)],
    // Don't reload the page when a build writes to dist/.
    server: { watch: { ignored: ["**/dist/**"] } },
  };
});
