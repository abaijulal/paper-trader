import { request } from "node:https";
import { parseReflection, type Reflection } from "../src/reflection";

/** Longest entry sent to the AI; about ten minutes of talking. */
export const MAX_ENTRY_LENGTH = 8000;

const GEMINI_MODEL = "gemini-flash-latest";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const INSTRUCTIONS = `You read someone's end-of-day voice journal entry. It was spoken aloud and transcribed, so expect run-on sentences and a few misheard words.

Respond like a warm, honest friend who listened:
- rating: a whole number from 1 to 10 for how the day went, judged by what they said (5 is an ordinary day).
- summary: one or two sentences, in the second person ("You..."), covering the main things that happened.
- reply: two or three sentences reacting to their day. Be specific to what they said. Encourage what went well, and if something clearly hurt the day (little sleep, skipped meals, stress), mention one small, practical thing to try. No therapy language, no lists, no emojis.`;

export interface ApiResult {
  status: number;
  body: Reflection | { error: string };
}

class ReflectError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Pulls the entry text out of a request body, rejecting anything missing, blank, or too long. */
export function readEntryText(rawBody: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new ReflectError("Request body must be JSON.", 400);
  }
  const text =
    typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>).text
      : undefined;
  if (typeof text !== "string" || text.trim() === "") {
    throw new ReflectError("The entry is empty.", 400);
  }
  if (text.length > MAX_ENTRY_LENGTH) {
    throw new ReflectError(
      "This entry is too long for the AI. Try a shorter one.",
      400,
    );
  }
  return text.trim();
}

export function buildGeminiRequest(entryText: string): object {
  return {
    systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
    contents: [{ role: "user", parts: [{ text: entryText }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          rating: { type: "INTEGER" },
          summary: { type: "STRING" },
          reply: { type: "STRING" },
        },
        required: ["rating", "summary", "reply"],
      },
    },
  };
}

/** Finds the reflection inside Gemini's response, or throws if it isn't there. */
export function readGeminiReflection(geminiResponse: unknown): Reflection {
  const candidates = (geminiResponse as { candidates?: unknown })?.candidates;
  const firstCandidate = Array.isArray(candidates) ? candidates[0] : undefined;
  const text = firstCandidate?.content?.parts?.[0]?.text;
  if (typeof text !== "string") {
    throw new ReflectError(
      "The AI didn't respond to this entry. Try rewording it.",
      502,
    );
  }
  let reflection: Reflection | null;
  try {
    reflection = parseReflection(JSON.parse(text));
  } catch {
    reflection = null;
  }
  if (reflection === null) {
    throw new ReflectError(
      "The AI sent back something unexpected. Try again.",
      502,
    );
  }
  return reflection;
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

function geminiFailure(status: number): ReflectError {
  if (status === 429) {
    return new ReflectError(
      "The AI is busy right now. Wait a minute and try again.",
      503,
    );
  }
  if (status === 400 || status === 401 || status === 403) {
    return new ReflectError(
      "The AI service rejected the app's key. Check GEMINI_API_KEY in .env.",
      500,
    );
  }
  return new ReflectError(
    "The AI service had a problem. Try again in a minute.",
    502,
  );
}

const UPBEAT_WORDS = [
  "great",
  "good",
  "fun",
  "happy",
  "productive",
  "gym",
  "workout",
  "finished",
  "proud",
  "relaxed",
  "friends",
  "awesome",
];
const ROUGH_WORDS = [
  "tired",
  "stressed",
  "bad",
  "sick",
  "skipped",
  "sad",
  "exhausted",
  "anxious",
  "behind",
  "late",
  "rough",
  "annoyed",
];

function countWords(words: string[], from: string[]): number {
  return words.filter((word) => from.includes(word)).length;
}

/**
 * A made-up response for when no AI key is set, so the app still works end to end.
 * The rating comes from simple word cues; the AI will replace this once connected.
 */
export function sampleReflection(entryText: string): Reflection {
  const words = entryText.toLowerCase().match(/[a-z']+/g) ?? [];
  const score =
    6 + countWords(words, UPBEAT_WORDS) - countWords(words, ROUGH_WORDS);
  const rating = Math.min(10, Math.max(1, score));
  const firstSentence = entryText.split(/(?<=[.!?])\s/)[0].trim();
  const shortened =
    firstSentence.length > 140
      ? `${firstSentence.slice(0, 137).trimEnd()}…`
      : firstSentence;
  const reply =
    rating >= 8
      ? "Sounds like a strong day. Notice what made it work so you can repeat it."
      : rating >= 5
        ? "A steady day. Tomorrow, try one small thing that would make it a little better."
        : "Sounds like a rough one. Go easy on yourself tonight and get some sleep.";
  return {
    rating,
    summary: `You said: "${shortened}"`,
    reply,
    isSample: true,
  };
}

/** Handles one POST /api/reflect request. Never throws; errors become a status and message. */
export async function handleReflectRequest(
  rawBody: string,
  apiKey: string | undefined,
): Promise<ApiResult> {
  try {
    const entryText = readEntryText(rawBody);
    if (apiKey === undefined || apiKey.trim() === "") {
      return { status: 200, body: sampleReflection(entryText) };
    }
    const gemini = await postJson(
      GEMINI_URL,
      { "x-goog-api-key": apiKey.trim() },
      buildGeminiRequest(entryText),
    );
    if (gemini.status !== 200) {
      // Log only the status: the response could echo the entry, which is private.
      console.error(`Gemini request failed with status ${gemini.status}`);
      throw geminiFailure(gemini.status);
    }
    return { status: 200, body: readGeminiReflection(gemini.body) };
  } catch (error) {
    if (error instanceof ReflectError) {
      return { status: error.status, body: { error: error.message } };
    }
    console.error("Couldn't reach Gemini:", (error as Error).message);
    return {
      status: 502,
      body: { error: "Couldn't reach the AI service. Try again in a minute." },
    };
  }
}
