/** One question asked on the Ask tab and the answer it got. */
export interface AskedQuestion {
  question: string;
  answer: string;
  isSample: boolean;
  askedAt: string;
}

const HISTORY_KEY = "voice-journal.questions";
/** Only the most recent questions are kept, so storage doesn't fill up. */
export const MAX_SAVED_QUESTIONS = 30;

function isAskedQuestion(value: unknown): value is AskedQuestion {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { question, answer, isSample, askedAt } = value as Record<
    string,
    unknown
  >;
  return (
    typeof question === "string" &&
    typeof answer === "string" &&
    typeof isSample === "boolean" &&
    typeof askedAt === "string"
  );
}

/** Saved questions, newest first. Missing or corrupted data gives an empty list. */
export function loadAskHistory(storage: Storage): AskedQuestion[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isAskedQuestion) : [];
  } catch {
    return [];
  }
}

export function saveToAskHistory(storage: Storage, asked: AskedQuestion): void {
  const history = [asked, ...loadAskHistory(storage)].slice(
    0,
    MAX_SAVED_QUESTIONS,
  );
  storage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export function clearAskHistory(storage: Storage): void {
  storage.removeItem(HISTORY_KEY);
}
