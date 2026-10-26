import type { RouteResult } from "./marketData";

/** Wraps a route handler as a Vercel GET function. */
export function vercelGet(
  handle: (params: URLSearchParams) => Promise<RouteResult>,
) {
  return async (request: Request): Promise<Response> => {
    const result = await handle(new URL(request.url).searchParams);
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: {
        "Content-Type": "application/json",
        // Lets everyone watching the same symbol share one fetch per second.
        "Cache-Control": "s-maxage=1",
      },
    });
  };
}
