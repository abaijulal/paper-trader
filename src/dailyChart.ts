import { AHEAD, GAME_STOCKS, type Guess, SHOWN } from "./guessGame";
import { candleDate } from "./guessReview";
import type { Candle } from "./marketApi";

const DAY_MS = 86_400_000;
/** Daily #1 was the day the daily chart launched. */
const FIRST_DAILY = "2026-11-03";

/** Today's date in New York, so everyone gets the same daily chart wherever they are. */
export function newYorkToday(now: number): string {
  return new Date(now).toLocaleDateString("en-CA", {
    timeZone: "America/New_York",
  });
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

export function dailyNumber(date: string): number {
  return dayNumber(date) - dayNumber(FIRST_DAILY) + 1;
}

/** A random number generator that gives the same numbers for the same seed. */
function seeded(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The stock and past date for a day's chart: the same for everyone on that
 * date, somewhere between about 4 years and a month before it.
 */
export function dailyPick(date: string): { symbol: string; target: string } {
  const random = seeded(
    [...date].reduce((hash, char) => hash * 31 + char.charCodeAt(0), 7),
  );
  const symbol = GAME_STOCKS[Math.floor(random() * GAME_STOCKS.length)];
  const daysBack = 30 + Math.floor(random() * (4 * 365 - 30));
  const target = new Date(Date.parse(`${date}T00:00:00Z`) - daysBack * DAY_MS)
    .toISOString()
    .slice(0, 10);
  return { symbol, target };
}

/** The candle to stop on: the first trading day on or after the target date. */
export function dailyDay(candles: Candle[], target: string): number {
  const found = candles.findIndex((candle) => candleDate(candle) >= target);
  const index = found < 0 ? candles.length - 1 : found;
  return Math.min(Math.max(index, SHOWN - 1), candles.length - 1 - AHEAD);
}

/** One day's daily guess. */
export interface DailyResult {
  date: string;
  guess: Guess;
  correct: boolean;
}

/** Days played, days right, and how many daily charts in a row were right. */
export function dailyStats(results: DailyResult[]): {
  played: number;
  right: number;
  streak: number;
} {
  const byNumber = new Map(results.map((r) => [dailyNumber(r.date), r]));
  const latest = Math.max(0, ...byNumber.keys());
  let streak = 0;
  for (let n = latest; byNumber.get(n)?.correct; n--) streak++;
  return {
    played: results.length,
    right: results.filter((r) => r.correct).length,
    streak,
  };
}

/** Text to paste in a group chat. Leaves out the stock so it doesn't spoil the chart. */
export function shareText(result: DailyResult, streak: number): string {
  return [
    `Paper Trader Daily #${dailyNumber(result.date)} ${result.correct ? "✓" : "✗"}`,
    result.correct
      ? `Called the 5-day move${streak > 1 ? ` · daily streak ${streak} 🔥` : ""}`
      : "Missed the 5-day move. Can you beat me?",
  ].join("\n");
}

const DAILY_KEY = "paper-daily-v1";

export function loadDailyResults(
  storage: Pick<Storage, "getItem">,
): DailyResult[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(DAILY_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (r): r is DailyResult =>
            typeof r?.date === "string" && typeof r?.correct === "boolean",
        )
      : [];
  } catch {
    return [];
  }
}

export function saveDailyResults(
  storage: Pick<Storage, "setItem">,
  results: DailyResult[],
): void {
  try {
    storage.setItem(DAILY_KEY, JSON.stringify(results));
  } catch {
    // Without storage, today's result lasts until the page closes.
  }
}
