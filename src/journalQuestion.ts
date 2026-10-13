import { formatDayLabel } from "./days";
import type { JournalEntry } from "./entries";
import { findTag, tagName } from "./tags";

export const MAX_QUESTION_LENGTH = 500;
/** How many recent entries are sent with a question; about four months of daily entries. */
export const MAX_ENTRIES_PER_QUESTION = 120;

/** One entry as it's sent with a question: readable labels instead of ids, so the AI can quote them. */
export interface QuestionEntry {
  day: string;
  text: string;
  rating?: number;
  tags?: string[];
}

export interface JournalAnswer {
  answer: string;
  isSample?: boolean;
}

export function toQuestionEntries(entries: JournalEntry[]): QuestionEntry[] {
  return entries.slice(0, MAX_ENTRIES_PER_QUESTION).map((entry) => {
    const questionEntry: QuestionEntry = {
      day: formatDayLabel(new Date(entry.createdAt)),
      text: entry.text,
    };
    if (entry.reflection !== undefined) {
      questionEntry.rating = entry.reflection.rating;
    }
    const tags = (entry.tags ?? []).flatMap((id) => {
      const tag = findTag(id);
      return tag === undefined ? [] : [tagName(tag)];
    });
    if (tags.length > 0) {
      questionEntry.tags = tags;
    }
    return questionEntry;
  });
}

export function parseJournalAnswer(value: unknown): JournalAnswer | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { answer, isSample } = value as Record<string, unknown>;
  if (typeof answer !== "string" || answer.trim() === "") {
    return null;
  }
  return { answer: answer.trim(), isSample: isSample === true };
}
