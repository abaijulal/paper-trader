import { defineConfig, type Plugin } from "vite";
import {
  handleChartRequest,
  handleQuotesRequest,
  type RouteResult,
} from "./server/marketData";
import { handleOptionsRequest } from "./server/options";

/** The same routes Vercel serves from api/, run inside the dev server. */
const API_ROUTES: Record<
  string,
  (params: URLSearchParams) => Promise<RouteResult>
> = {
  "/api/chart": handleChartRequest,
  "/api/quotes": handleQuotesRequest,
  "/api/options": handleOptionsRequest,
};

function marketApi(): Plugin {
  return {
    name: "market-api",
    configureServer(server) {
      for (const [path, handle] of Object.entries(API_ROUTES)) {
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
    },
  };
}

export default defineConfig({
  plugins: [marketApi()],
});
