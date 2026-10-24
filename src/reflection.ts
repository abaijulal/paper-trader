/** What a day's entry says about the things that tend to shape a day. Null means it didn't say. */
export interface DayFactors {
  sleepHours: number | null;
  gym: boolean | null;
  ateWell: boolean | null;
  social: boolean | null;
  productive: boolean | null;
  stressed: boolean | null;
}

const BOOLEAN_FACTORS = [
  "gym",
  "ateWell",
  "social",
  "productive",
  "stressed",
] as const;

/** Checks the AI's factor reading; anything malformed becomes null rather than failing the whole response. */
export function parseFactors(value: unknown): DayFactors | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const asBoolean = (field: unknown) =>
    typeof field === "boolean" ? field : null;
  const sleep = raw.sleepHours;
  return {
    sleepHours:
      typeof sleep === "number" && sleep > 0 && sleep <= 16 ? sleep : null,
    ...(Object.fromEntries(
      BOOLEAN_FACTORS.map((key) => [key, asBoolean(raw[key])]),
    ) as Omit<DayFactors, "sleepHours">),
  };
}

/** The AI's response to one journal entry. */
export interface Reflection {
  /** How the day went, from 1 (awful) to 10 (great). */
  rating: number;
  summary: string;
  reply: string;
  /** True when this was made up locally because the AI isn't connected yet. */
  isSample?: boolean;
  /** The AI's reading of sleep, gym, food, and so on, used for pattern finding. */
  factors?: DayFactors;
}

/** Checks that a value really is a Reflection, trimming its text. Returns null if not. */
export function parseReflection(value: unknown): Reflection | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { rating, summary, reply, isSample, factors } = value as Record<
    string,
    unknown
  >;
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
  const parsedFactors = parseFactors(factors);
  if (parsedFactors !== null) {
    reflection.factors = parsedFactors;
  }
  return reflection;
}
