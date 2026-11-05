import { CHEAT_SHEET } from "./candleCheatSheet";
import { AHEAD } from "./guessGame";
import type { Candle } from "./marketApi";
import { type CandlePattern, findPatterns, PATTERN_NAMES } from "./patterns";

export type Difficulty = "normal" | "hard";

/** The five basic patterns Normal asks about. */
export const QUIZ_PATTERNS = [
  "Hammer",
  "Shooting star",
  "Doji",
  "Bullish engulfing",
  "Bearish engulfing",
];

/** Hard asks about every pattern the detector knows. */
export const HARD_PATTERNS: string[] = [...PATTERN_NAMES];

/** Patterns that look alike but mean something different, so Hard always offers one. */
export const LOOKALIKES: Record<string, string> = {
  Hammer: "Hanging man",
  "Hanging man": "Hammer",
  "Shooting star": "Inverted hammer",
  "Inverted hammer": "Shooting star",
  "Bullish engulfing": "Bullish harami",
  "Bullish harami": "Bullish engulfing",
  "Bearish engulfing": "Bearish harami",
  "Bearish harami": "Bearish engulfing",
  "Piercing line": "Bullish engulfing",
  "Dark cloud cover": "Bearish engulfing",
  "Morning star": "Evening star",
  "Evening star": "Morning star",
  "Three white soldiers": "Three black crows",
  "Three black crows": "Three white soldiers",
  "Bullish marubozu": "Three white soldiers",
  "Bearish marubozu": "Three black crows",
  Doji: "Hammer",
};

/** Candles shown before the highlighted one, for context. */
export const CONTEXT = 30;
export const CHOICES = { normal: 4, hard: 6 };
export const PATTERN_STATS_KEY = "paper-pattern-stats-v1";
export const HARD_STATS_KEY = "paper-pattern-hard-stats-v1";

export const patternsFor = (difficulty: Difficulty) =>
  difficulty === "hard" ? HARD_PATTERNS : QUIZ_PATTERNS;

/**
 * Picks a pattern on the chart to ask about: first a pattern name at random
 * (so common dojis don't crowd out the rest), then one place it appears with
 * room before and after. Null if the chart has none of `names`.
 */
export function pickQuestion(
  candles: Candle[],
  random = Math.random,
  names: string[] = QUIZ_PATTERNS,
): CandlePattern | null {
  const usable = findPatterns(candles).filter(
    (pattern) =>
      pattern.index >= CONTEXT && pattern.index < candles.length - AHEAD,
  );
  const present = names.filter((name) =>
    usable.some((pattern) => pattern.name === name),
  );
  if (present.length === 0) return null;
  const name = present[Math.floor(random() * present.length)];
  const matches = usable.filter((pattern) => pattern.name === name);
  return matches[Math.floor(random() * matches.length)];
}

/**
 * The right answer plus others from the same difficulty, in random order.
 * Hard always includes the answer's look-alike.
 */
export function choicesFor(
  answer: string,
  random = Math.random,
  difficulty: Difficulty = "normal",
): string[] {
  const pool = patternsFor(difficulty);
  const count = CHOICES[difficulty];
  const picked = [answer];
  const lookalike = LOOKALIKES[answer];
  if (difficulty === "hard" && lookalike && pool.includes(lookalike)) {
    picked.push(lookalike);
  }
  const others = pool.filter((name) => !picked.includes(name));
  while (picked.length < count && others.length) {
    const index = Math.floor(random() * others.length);
    picked.push(others.splice(index, 1)[0]);
  }
  // Shuffle so the right answer isn't always first.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked;
}

/**
 * In Hard, how many candles to show after the pattern (0 to 5), so it isn't
 * always the last candle and you have to find it.
 */
export function hardTail(random = Math.random): number {
  return Math.floor(random() * (AHEAD + 1));
}

/** The cheat sheet's one-line meaning for a pattern. */
export function patternMeaning(name: string): string {
  return (
    CHEAT_SHEET.flatMap((section) => section.entries).find(
      (entry) => entry.name === name,
    )?.meaning ?? ""
  );
}
