/** The AI's response to one journal entry. */
export interface Reflection {
  /** How the day went, from 1 (awful) to 10 (great). */
  rating: number;
  summary: string;
  reply: string;
  /** True when this was made up locally because the AI isn't connected yet. */
  isSample?: boolean;
}

/** Checks that a value really is a Reflection, trimming its text. Returns null if not. */
export function parseReflection(value: unknown): Reflection | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { rating, summary, reply, isSample } = value as Record<string, unknown>;
  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 10
  ) {
    return null;
  }
  if (typeof summary !== "string" || typeof reply !== "string") {
    return null;
  }
  if (summary.trim() === "" || reply.trim() === "") {
    return null;
  }
  const reflection: Reflection = {
    rating,
    summary: summary.trim(),
    reply: reply.trim(),
  };
  if (isSample === true) {
    reflection.isSample = true;
  }
  return reflection;
}
