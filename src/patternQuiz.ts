import { CHEAT_SHEET } from "./candleCheatSheet";
import { AHEAD } from "./guessGame";
import type { Candle } from "./marketApi";
import { type CandlePattern, findPatterns } from "./patterns";

/** The patterns the chart's detector can find, so every answer can be checked. */
export const QUIZ_PATTERNS = [
  "Hammer",
  "Shooting star",
  "Doji",
  "Bullish engulfing",
  "Bearish engulfing",
];

/** Candles shown before the highlighted one, for context. */
export const CONTEXT = 30;
export const CHOICES = 4;
export const PATTERN_STATS_KEY = "paper-pattern-stats-v1";

/**
 * Picks a pattern on the chart to ask about: first a pattern name at random
 * (so common dojis don't crowd out the rest), then one place it appears with
 * room before and after. Null if the chart has none.
 */
export function pickQuestion(
  candles: Candle[],
  random = Math.random,
): CandlePattern | null {
  const usable = findPatterns(candles).filter(
    (pattern) =>
      pattern.index >= CONTEXT && pattern.index < candles.length - AHEAD,
  );
  const names = QUIZ_PATTERNS.filter((name) =>
    usable.some((pattern) => pattern.name === name),
  );
  if (names.length === 0) return null;
  const name = names[Math.floor(random() * names.length)];
  const matches = usable.filter((pattern) => pattern.name === name);
  return matches[Math.floor(random() * matches.length)];
}

/** The right answer and three others, in random order. */
export function choicesFor(answer: string, random = Math.random): string[] {
  const others = QUIZ_PATTERNS.filter((name) => name !== answer);
  const picked = [answer];
  while (picked.length < CHOICES) {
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

/** The cheat sheet's one-line meaning for a pattern. */
export function patternMeaning(name: string): string {
  return (
    CHEAT_SHEET.flatMap((section) => section.entries).find(
      (entry) => entry.name === name,
    )?.meaning ?? ""
  );
}
