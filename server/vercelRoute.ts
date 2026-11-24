import type { RouteResult } from "./marketData.js";

/** Big enough for a few hundred trades sent for analysis. */
export const MAX_BODY_BYTES = 512 * 1024;

function json(status: number, body: object, headers = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/** Wraps a market data handler as a Vercel GET function. */
export function vercelGet(
  handle: (params: URLSearchParams) => Promise<RouteResult>,
) {
  return async (request: Request): Promise<Response> => {
    const result = await handle(new URL(request.url).searchParams);
    // Lets everyone watching the same symbol share one fetch per second.
    return json(result.status, result.body, { "Cache-Control": "s-maxage=1" });
  };
}

/**
 * Wraps an AI handler as a Vercel POST function. The key comes from Vercel's
 * environment settings, never from the request.
 */
export function vercelPost(
  handle: (rawBody: string, apiKey: string | undefined) => Promise<RouteResult>,
) {
  return async (request: Request): Promise<Response> => {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody) > MAX_BODY_BYTES) {
      return json(413, { error: "That's too much to send." });
    }
    const result = await handle(rawBody, process.env.GEMINI_API_KEY);
    return json(result.status, result.body);
  };
}
