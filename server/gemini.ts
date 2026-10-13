import { request } from "node:https";

const GEMINI_MODEL = "gemini-flash-latest";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

/** An error with a message that is safe and useful to show in the app. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface ApiResult {
  status: number;
  body: object;
}

export function hasApiKey(apiKey: string | undefined): apiKey is string {
  return apiKey !== undefined && apiKey.trim() !== "";
}

export function readJsonObject(rawBody: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new ApiError("Request body must be JSON.", 400);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ApiError("Request body must be a JSON object.", 400);
  }
  return parsed as Record<string, unknown>;
}

/** The text of Gemini's first answer, or null if it gave none (for example, a blocked request). */
export function geminiText(geminiResponse: unknown): string | null {
  const candidates = (geminiResponse as { candidates?: unknown })?.candidates;
  const firstCandidate = Array.isArray(candidates) ? candidates[0] : undefined;
  const text = firstCandidate?.content?.parts?.[0]?.text;
  return typeof text === "string" ? text : null;
}

/** Posts JSON over HTTPS. Uses node:https rather than fetch because Node 16 has no fetch. */
function postJson(
  url: string,
  headers: Record<string, string>,
  body: object,
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const outgoing = request(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        timeout: 30_000,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let parsed: unknown = null;
          try {
            parsed = JSON.parse(text);
          } catch {
            // Leave parsed as null; the status code still tells the caller what happened.
          }
          resolve({ status: response.statusCode ?? 500, body: parsed });
        });
      },
    );
    outgoing.on("timeout", () =>
      outgoing.destroy(new Error("Gemini timed out")),
    );
    outgoing.on("error", reject);
    outgoing.end(JSON.stringify(body));
  });
}

function geminiFailure(status: number): ApiError {
  if (status === 429) {
    return new ApiError(
      "The AI is busy right now. Wait a minute and try again.",
      503,
    );
  }
  if (status === 400 || status === 401 || status === 403) {
    return new ApiError(
      "The AI service rejected the app's key. Check GEMINI_API_KEY in .env.",
      500,
    );
  }
  return new ApiError(
    "The AI service had a problem. Try again in a minute.",
    502,
  );
}

export async function callGemini(
  apiKey: string,
  requestBody: object,
): Promise<unknown> {
  let response: { status: number; body: unknown };
  try {
    response = await postJson(
      GEMINI_URL,
      { "x-goog-api-key": apiKey.trim() },
      requestBody,
    );
  } catch (error) {
    console.error("Couldn't reach Gemini:", (error as Error).message);
    throw new ApiError(
      "Couldn't reach the AI service. Try again in a minute.",
      502,
    );
  }
  if (response.status !== 200) {
    // Log only the status: the response could echo journal text, which is private.
    console.error(`Gemini request failed with status ${response.status}`);
    throw geminiFailure(response.status);
  }
  return response.body;
}

/** Runs one API request's work, turning any failure into a status and message instead of throwing. */
export async function respond(work: () => Promise<object>): Promise<ApiResult> {
  try {
    return { status: 200, body: await work() };
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: error.status, body: { error: error.message } };
    }
    console.error("Unexpected API error:", (error as Error).message);
    return { status: 500, body: { error: "Something went wrong. Try again." } };
  }
}
