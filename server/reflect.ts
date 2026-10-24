import {
  ApiError,
  type ApiResult,
  callGemini,
  geminiText,
  hasApiKey,
  readJsonObject,
  respond,
} from "./gemini";
import { parseReflection, type Reflection } from "../src/reflection";

/** Longest entry sent to the AI; about ten minutes of talking. */
export const MAX_ENTRY_LENGTH = 8000;

const INSTRUCTIONS = `You read someone's end-of-day voice journal entry. It was spoken aloud and transcribed, so expect run-on sentences and a few misheard words.

Respond like a warm, honest friend who listened:
- rating: a whole number from 1 to 10 for how the day went, judged by what they said (5 is an ordinary day).
- summary: one or two sentences, in the second person ("You..."), covering the main things that happened.
- reply: two or three sentences reacting to their day. Be specific to what they said. Encourage what went well, and if something clearly hurt the day (little sleep, skipped meals, stress), mention one small, practical thing to try. No therapy language, no lists, no emojis.
- factors: what the entry says about each of these, or null if it doesn't say: sleepHours (hours slept last night, a number), gym (worked out or exercised), ateWell (ate well vs. skipped meals or junk food), social (spent time with friends or family), productive (got work or school done), stressed (felt stressed, anxious, or overwhelmed).`;

/** Pulls the entry text out of a request body, rejecting anything missing, blank, or too long. */
export function readEntryText(rawBody: string): string {
  const { text } = readJsonObject(rawBody);
  if (typeof text !== "string" || text.trim() === "") {
    throw new ApiError("The entry is empty.", 400);
  }
  if (text.length > MAX_ENTRY_LENGTH) {
    throw new ApiError(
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
          factors: {
            type: "OBJECT",
            properties: {
              sleepHours: { type: "NUMBER", nullable: true },
              gym: { type: "BOOLEAN", nullable: true },
              ateWell: { type: "BOOLEAN", nullable: true },
              social: { type: "BOOLEAN", nullable: true },
              productive: { type: "BOOLEAN", nullable: true },
              stressed: { type: "BOOLEAN", nullable: true },
            },
          },
        },
        required: ["rating", "summary", "reply"],
      },
    },
  };
}

/** Finds the reflection inside Gemini's response, or throws if it isn't there. */
export function readGeminiReflection(geminiResponse: unknown): Reflection {
  const text = geminiText(geminiResponse);
  if (text === null) {
    throw new ApiError(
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
    throw new ApiError(
      "The AI sent back something unexpected. Try again.",
      502,
    );
  }
  return reflection;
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
export function handleReflectRequest(
  rawBody: string,
  apiKey: string | undefined,
): Promise<ApiResult> {
  return respond(async () => {
    const entryText = readEntryText(rawBody);
    if (!hasApiKey(apiKey)) {
      return sampleReflection(entryText);
    }
    return readGeminiReflection(
      await callGemini(apiKey, buildGeminiRequest(entryText)),
    );
  });
}
