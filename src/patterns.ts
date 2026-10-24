import { addDays, dayKey, groupByDay, startOfDay } from "./days";
import type { JournalEntry } from "./entries";
import type { DayFactors } from "./reflection";
import { loadCustomTagsSafely, tagName } from "./tags";

export const NO_FACTORS: DayFactors = {
  sleepHours: null,
  gym: null,
  ateWell: null,
  social: null,
  productive: null,
  stressed: null,
};

const NUMBER_WORDS: Record<string, number> = {
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const SLEEP_PATTERNS = [
  /\b(?:slept|sleep|got)\b[^.!?\d]{0,20}?(\d{1,2}(?:\.\d)?|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:hours|hrs|hr|h)\b/,
  /\b(\d{1,2}(?:\.\d)?|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:hours|hrs)\s+of\s+sleep\b/,
];

function readSleepHours(text: string): number | null {
  for (const pattern of SLEEP_PATTERNS) {
    const match = pattern.exec(text);
    if (match !== null) {
      const hours = NUMBER_WORDS[match[1]] ?? Number(match[1]);
      return hours > 0 && hours <= 16 ? hours : null;
    }
  }
  return null;
}

/** True if a "yes" phrase appears, false if a "no" phrase does (no wins), null if neither. */
function mentions(text: string, yes: RegExp, no?: RegExp): boolean | null {
  if (no !== undefined && no.test(text)) {
    return false;
  }
  return yes.test(text) ? true : null;
}

/**
 * Reads factors out of what was said with simple word matching. Used until the
 * AI is connected, and for any factor the AI didn't fill in.
 */
export function extractFactors(text: string): DayFactors {
  const lowered = text.toLowerCase();
  return {
    sleepHours: readSleepHours(lowered),
    gym: mentions(
      lowered,
      /\b(gym|work(ed)? ?out|lift(ed|ing)?|ran|run|running|exercis(e|ed|ing)|pr\b)/,
      /\b(skipped|missed|no)\s+(the\s+)?(gym|workout|lift)/,
    ),
    ateWell: mentions(
      lowered,
      /\b(ate well|healthy|salad|cooked|meal prep|hit my (protein|calories)|good food)\b/,
      /\b(skipped (a |my )?(meal|breakfast|lunch|dinner)|junk food|fast food|didn'?t eat|barely ate)\b/,
    ),
    social: mentions(
      lowered,
      /\b(friends?|hung out|hang out|party|dinner with|lunch with|called (my )?(mom|dad|family|parents))\b/,
    ),
    productive: mentions(
      lowered,
      /\b(productive|finished|got a lot done|focused|submitted|got (it|everything) done)\b/,
      /\b(unproductive|procrastinat\w*|got nothing done|wasted the day)\b/,
    ),
    stressed: mentions(
      lowered,
      /\b(stress(ed|ful)?|anxious|anxiety|overwhelmed|panick?(ed|ing)?|worried)\b/,
      /\b(not stressed|no stress|relaxed|chill)\b/,
    ),
  };
}

/** An entry's factors: the AI's reading where it gave one, tags, then word matching. */
export function factorsOf(entry: JournalEntry): DayFactors {
  const fromText = extractFactors(entry.text);
  const fromAi = entry.reflection?.factors ?? NO_FACTORS;
  const tags = new Set(entry.tags ?? []);
  const pick = <K extends keyof DayFactors>(key: K): DayFactors[K] =>
    fromAi[key] ?? fromText[key];
  return {
    sleepHours: pick("sleepHours"),
    gym: tags.has("gym") ? true : pick("gym"),
    ateWell: tags.has("ate-well") ? true : pick("ateWell"),
    social: tags.has("social") ? true : pick("social"),
    productive: tags.has("productive") ? true : pick("productive"),
    stressed: tags.has("stressed") ? true : pick("stressed"),
  };
}

export interface Pattern {
  text: string;
  /** How many rating points apart the two groups of days are. */
  gap: number;
}

interface RatedDay {
  rating: number;
  factors: DayFactors;
  tags: Set<string>;
}

/** How far back patterns look. */
export const PATTERN_WINDOW_DAYS = 60;
/** Each side of a comparison needs at least this many rated days, so one odd day can't make a pattern. */
export const MIN_DAYS_PER_SIDE = 2;
/** Gaps smaller than this (in rating points) are noise, not patterns. */
export const MIN_GAP = 1;

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function combineDay(entries: JournalEntry[]): RatedDay | null {
  const rated = entries.filter((entry) => entry.reflection !== undefined);
  if (rated.length === 0) {
    return null;
  }
  const all = entries.map(factorsOf);
  const anyTrue = (key: Exclude<keyof DayFactors, "sleepHours">) =>
    all.some((factors) => factors[key] === true);
  const sleeps = all.flatMap((factors) =>
    factors.sleepHours === null ? [] : [factors.sleepHours],
  );
  return {
    rating: mean(rated.map((entry) => entry.reflection?.rating ?? 0)),
    factors: {
      sleepHours: sleeps.length === 0 ? null : Math.max(...sleeps),
      gym: anyTrue("gym"),
      ateWell: anyTrue("ateWell"),
      social: anyTrue("social"),
      productive: anyTrue("productive"),
      stressed: anyTrue("stressed"),
    },
    tags: new Set(entries.flatMap((entry) => entry.tags ?? [])),
  };
}

function compare(
  days: RatedDay[],
  matches: (day: RatedDay) => boolean | null,
  phrase: string,
): Pattern | null {
  const withIt: number[] = [];
  const without: number[] = [];
  for (const day of days) {
    const result = matches(day);
    if (result === true) {
      withIt.push(day.rating);
    } else if (result === false) {
      without.push(day.rating);
    }
  }
  if (withIt.length < MIN_DAYS_PER_SIDE || without.length < MIN_DAYS_PER_SIDE) {
    return null;
  }
  const withAverage = mean(withIt);
  const withoutAverage = mean(without);
  const gap = Math.abs(withAverage - withoutAverage);
  if (gap < MIN_GAP) {
    return null;
  }
  return {
    gap,
    text: `On days you ${phrase}, you averaged ${withAverage.toFixed(1)}, vs ${withoutAverage.toFixed(1)} otherwise.`,
  };
}

/** The strongest patterns across recent rated days, biggest difference first. */
export function findPatterns(
  entries: JournalEntry[],
  today: Date = new Date(),
  limit = 3,
): Pattern[] {
  const since = dayKey(addDays(startOfDay(today), -PATTERN_WINDOW_DAYS));
  const recent = entries.filter(
    (entry) => dayKey(new Date(entry.createdAt)) >= since,
  );
  const days = [...groupByDay(recent).values()].flatMap((dayEntries) => {
    const day = combineDay(dayEntries);
    return day === null ? [] : [day];
  });

  const candidates: (Pattern | null)[] = [
    compare(
      days,
      (day) =>
        day.factors.sleepHours === null ? null : day.factors.sleepHours >= 7,
      "slept 7+ hours",
    ),
    compare(days, (day) => day.factors.gym === true, "worked out"),
    compare(days, (day) => day.factors.ateWell === true, "ate well"),
    compare(
      days,
      (day) => day.factors.social === true,
      "saw friends or family",
    ),
    compare(days, (day) => day.factors.productive === true, "felt productive"),
    compare(days, (day) => day.factors.stressed === true, "felt stressed"),
    ...loadCustomTagsSafely().map((tag) =>
      compare(days, (day) => day.tags.has(tag.id), `tagged ${tagName(tag)}`),
    ),
  ];
  return candidates
    .filter((pattern): pattern is Pattern => pattern !== null)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, limit);
}

/** How many rated days there are in the pattern window, to show progress before patterns appear. */
export function ratedDayCount(
  entries: JournalEntry[],
  today: Date = new Date(),
): number {
  const since = dayKey(addDays(startOfDay(today), -PATTERN_WINDOW_DAYS));
  return new Set(
    entries
      .filter(
        (entry) =>
          entry.reflection !== undefined &&
          dayKey(new Date(entry.createdAt)) >= since,
      )
      .map((entry) => dayKey(new Date(entry.createdAt))),
  ).size;
}
