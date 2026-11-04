import type { Candle } from "./marketApi";

/** Stocks the game picks from: well known, with five years of history. */
export const GAME_STOCKS = [
  "AAPL",
  "MSFT",
  "NVDA",
  "TSLA",
  "AMZN",
  "META",
  "GOOGL",
  "AMD",
  "SPY",
  "QQQ",
  "NFLX",
  "DIS",
  "KO",
  "JPM",
  "BA",
  "NKE",
  "WMT",
  "XOM",
  "COST",
  "INTC",
];

/** Candles shown before the guess. */
export const SHOWN = 60;
/** Trading days ahead the guess is about. */
export const AHEAD = 5;

export type Guess = "up" | "down";

/** A random day to stop the chart on, leaving room before and after it. */
export function pickDay(candleCount: number, random = Math.random): number {
  const first = SHOWN - 1;
  const last = candleCount - 1 - AHEAD;
  if (last < first) throw new Error("Not enough history for a round.");
  return first + Math.floor(random() * (last - first + 1));
}

/** How the price moved over the next `AHEAD` days, and whether the guess was right. */
export function judge(
  candles: Candle[],
  day: number,
  guess: Guess,
): { change: number; correct: boolean } {
  const start = candles[day].close;
  const end = candles[day + AHEAD].close;
  const change = end / start - 1;
  // A flat week counts for neither side, so call it a miss.
  return { change, correct: guess === "up" ? change > 0 : change < 0 };
}

export interface GameStats {
  played: number;
  correct: number;
  streak: number;
  bestStreak: number;
}

export const NEW_STATS: GameStats = {
  played: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
};

export function recordGuess(stats: GameStats, correct: boolean): GameStats {
  const streak = correct ? stats.streak + 1 : 0;
  return {
    played: stats.played + 1,
    correct: stats.correct + (correct ? 1 : 0),
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
  };
}

const STATS_KEY = "paper-guess-stats-v1";

/** Where Endless keeps its score; the pattern quiz passes its own key. */
export function loadStats(
  storage: Pick<Storage, "getItem">,
  key = STATS_KEY,
): GameStats {
  try {
    const saved = JSON.parse(storage.getItem(key) ?? "null");
    if (saved && typeof saved.played === "number") {
      return { ...NEW_STATS, ...saved };
    }
  } catch {
    // Fall through to fresh stats.
  }
  return { ...NEW_STATS };
}

export function saveStats(
  storage: Pick<Storage, "setItem">,
  stats: GameStats,
  key = STATS_KEY,
): void {
  try {
    storage.setItem(key, JSON.stringify(stats));
  } catch {
    // Without storage the score lasts until the page closes.
  }
}
