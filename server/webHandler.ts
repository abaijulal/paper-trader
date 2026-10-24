import type { ApiResult } from "./gemini";

/** Big enough for a question sent with a few months of entries. */
export const MAX_BODY_BYTES = 2 * 1024 * 1024;

export type RouteHandler = (
  rawBody: string,
  apiKey: string | undefined,
) => Promise<ApiResult>;

function json(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Turns one of the app's route handlers into a Vercel function. The key comes
 * from Vercel's environment settings, never from the request.
 */
export function vercelRoute(handle: RouteHandler) {
  return async function POST(request: Request): Promise<Response> {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody) > MAX_BODY_BYTES) {
      return json(413, { error: "That's too much text to send." });
    }
    const result = await handle(rawBody, process.env.GEMINI_API_KEY);
    return json(result.status, result.body);
  };
}
