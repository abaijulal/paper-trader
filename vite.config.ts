import { defineConfig, type Plugin } from "vite";
import { handleChartRequest } from "./server/marketData";

/** Serves /api/chart from the dev server, the same route Vercel serves from api/. */
function marketApi(): Plugin {
  return {
    name: "market-api",
    configureServer(server) {
      server.middlewares.use("/api/chart", (incoming, outgoing) => {
        const params = new URL(incoming.url ?? "/", "http://localhost")
          .searchParams;
        handleChartRequest(params).then((result) => {
          outgoing.statusCode = result.status;
          outgoing.setHeader("Content-Type", "application/json");
          outgoing.end(JSON.stringify(result.body));
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [marketApi()],
});
