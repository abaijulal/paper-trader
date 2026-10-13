import {
  type JournalAnswer,
  MAX_ENTRIES_PER_QUESTION,
  MAX_QUESTION_LENGTH,
  type QuestionEntry,
} from "../src/journalQuestion";
import {
  ApiError,
  type ApiResult,
  callGemini,
  geminiText,
  hasApiKey,
  readJsonObject,
  respond,
} from "./gemini";
import { MAX_ENTRY_LENGTH } from "./reflect";

const INSTRUCTIONS = `You answer questions about someone's personal voice journal, using only the entries provided. Each entry has a day, what they said (transcribed speech), and sometimes a 1-10 rating for the day and tags.

Talk to them directly ("you"). Answer in two to four sentences, and mention specific days (like "Tue, Oct 13") when it helps. Look for real connections across entries. If the entries don't contain enough to answer, say so plainly and suggest what they could mention in future entries. No lists, no emojis, no therapy language.`;

function parseQuestionEntry(value: unknown): QuestionEntry[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  const { day, text, rating, tags } = value as Record<string, unknown>;
  if (typeof day !== "string" || typeof text !== "string") {
    return [];
  }
  const entry: QuestionEntry = {
    day: day.slice(0, 40),
    text: text.slice(0, MAX_ENTRY_LENGTH),
  };
  if (typeof rating === "number" && rating >= 1 && rating <= 10) {
    entry.rating = Math.round(rating);
  }
  if (Array.isArray(tags)) {
    entry.tags = tags
      .filter((tag): tag is string => typeof tag === "string")
      .map((tag) => tag.slice(0, 40));
  }
  return [entry];
}

export function readQuestion(rawBody: string): {
  question: string;
  entries: QuestionEntry[];
} {
  const body = readJsonObject(rawBody);
  const { question } = body;
  if (typeof question !== "string" || question.trim() === "") {
    throw new ApiError("Type a question first.", 400);
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    throw new ApiError("That question is too long. Try a shorter one.", 400);
  }
  const entries = Array.isArray(body.entries)
    ? body.entries
        .slice(0, MAX_ENTRIES_PER_QUESTION)
        .flatMap(parseQuestionEntry)
    : [];
  if (entries.length === 0) {
    throw new ApiError(
      "Your journal is empty. Write a few entries first.",
      400,
    );
  }
  return { question: question.trim(), entries };
}

function describeEntry(entry: QuestionEntry): string {
  const details = [entry.day];
  if (entry.rating !== undefined) {
    details.push(`rated ${entry.rating}/10`);
  }
  if (entry.tags !== undefined && entry.tags.length > 0) {
    details.push(`tags: ${entry.tags.join(", ")}`);
  }
  return `[${details.join("; ")}]\n${entry.text}`;
}

export function buildAskRequest(
  question: string,
  entries: QuestionEntry[],
): object {
  const journal = entries.map(describeEntry).join("\n\n");
  return {
    systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
    contents: [
      {
        role: "user",
        parts: [
          { text: `Journal entries:\n\n${journal}\n\nQuestion: ${question}` },
        ],
      },
    ],
  };
}

const QUESTION_FILLER = new Set([
  "what",
  "when",
  "where",
  "which",
  "how",
  "why",
  "who",
  "did",
  "does",
  "was",
  "were",
  "the",
  "and",
  "are",
  "have",
  "has",
  "been",
  "last",
  "time",
  "feel",
  "felt",
  "day",
  "days",
  "most",
  "more",
  "lately",
  "about",
  "with",
  "that",
  "this",
  "for",
  "you",
  "myself",
]);

function searchableText(entry: QuestionEntry): string {
  return `${entry.text} ${(entry.tags ?? []).join(" ")}`.toLowerCase();
}

function ratedEntries(entries: QuestionEntry[]): QuestionEntry[] {
  return entries.filter((entry) => entry.rating !== undefined);
}

/**
 * A made-up answer for when no AI key is set: simple keyword matching,
 * so the Ask screen works end to end before the AI is connected.
 */
export function sampleAnswer(
  question: string,
  entries: QuestionEntry[],
): JournalAnswer {
  const lowered = question.toLowerCase();
  const rated = ratedEntries(entries);
  if (/\b(best|happiest|good)\b/.test(lowered) && rated.length > 0) {
    const best = rated.reduce((top, entry) =>
      (entry.rating ?? 0) > (top.rating ?? 0) ? entry : top,
    );
    return {
      answer: `Your highest-rated day was ${best.day} (${best.rating}/10). You said: "${best.text.slice(0, 120)}"`,
      isSample: true,
    };
  }
  if (/\b(worst|hardest|bad|rough)\b/.test(lowered) && rated.length > 0) {
    const worst = rated.reduce((low, entry) =>
      (entry.rating ?? 10) < (low.rating ?? 10) ? entry : low,
    );
    return {
      answer: `Your lowest-rated day was ${worst.day} (${worst.rating}/10). You said: "${worst.text.slice(0, 120)}"`,
      isSample: true,
    };
  }
  const keywords = (lowered.match(/[a-z']+/g) ?? []).filter(
    (word) => word.length >= 3 && !QUESTION_FILLER.has(word),
  );
  const matches = entries.filter((entry) => {
    const searchable = searchableText(entry);
    return keywords.some((word) => searchable.includes(word));
  });
  if (keywords.length === 0 || matches.length === 0) {
    return {
      answer:
        "None of your entries mention that yet. Once the AI is connected it can answer more open questions.",
      isSample: true,
    };
  }
  const latest = matches[0];
  const matchedWords = keywords.filter((word) =>
    matches.some((entry) => searchableText(entry).includes(word)),
  );
  return {
    answer: `${matches.length} of your ${entries.length} entries mention "${matchedWords.join('", "')}". The most recent was ${latest.day}${latest.rating === undefined ? "" : ` (${latest.rating}/10)`}.`,
    isSample: true,
  };
}

/** Handles one POST /api/ask request. Never throws; errors become a status and message. */
export function handleAskRequest(
  rawBody: string,
  apiKey: string | undefined,
): Promise<ApiResult> {
  return respond(async () => {
    const { question, entries } = readQuestion(rawBody);
    if (!hasApiKey(apiKey)) {
      return sampleAnswer(question, entries);
    }
    const answer = geminiText(
      await callGemini(apiKey, buildAskRequest(question, entries)),
    );
    if (answer === null || answer.trim() === "") {
      throw new ApiError(
        "The AI didn't answer that one. Try asking another way.",
        502,
      );
    }
    return { answer: answer.trim() };
  });
}
