import type { Candle } from "./marketApi";

/** One guess at where a stock will close on a Friday. */
export interface Prediction {
  id: string;
  symbol: string;
  /** The Friday it's about, YYYY-MM-DD. */
  friday: string;
  guess: number;
  /** The price when the guess was made, to judge the direction. */
  priceThen: number;
  /** Milliseconds since 1970. */
  madeAt: number;
  /** Filled in once Friday's close is known. */
  actual?: number;
}

export const MAX_PER_WEEK = 5;
const DAY_MS = 86_400_000;
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

/** The date and time in New York, where the market closes at 4 PM. */
function newYorkNow(ms: number): {
  date: string;
  weekday: number;
  hour: number;
} {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, part.value]),
  );
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    parts.weekday,
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday,
    hour: Number(parts.hour),
  };
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/**
 * The Friday guesses are open for right now: this week's, until Friday's 4 PM
 * close in New York; after that (and on weekends), next week's.
 */
export function openFriday(nowMs: number): string {
  const { date, weekday, hour } = newYorkNow(nowMs);
  let daysToFriday = (5 - weekday + 7) % 7;
  if (weekday === 5 && hour >= 16) daysToFriday = 7;
  return addDays(date, daysToFriday);
}

/** True once a Friday's close is in: after 4 PM New York time that day. */
export function isPast(friday: string, nowMs: number): boolean {
  const { date, hour } = newYorkNow(nowMs);
  return date > friday || (date === friday && hour >= 16);
}

/** Why a guess can't be added, or null if it can. */
export function predictionProblem(
  list: Prediction[],
  symbol: string,
  guess: number,
  friday: string,
): string | null {
  if (!TICKER.test(symbol)) return "Type a ticker symbol, like SPY.";
  if (!Number.isFinite(guess) || guess <= 0) {
    return "Type the price you think it will close at, like 745.";
  }
  const thisWeek = list.filter((item) => item.friday === friday);
  if (thisWeek.some((item) => item.symbol === symbol)) {
    return `You already have a guess for ${symbol} this Friday.`;
  }
  if (thisWeek.length >= MAX_PER_WEEK) {
    return `You can make up to ${MAX_PER_WEEK} guesses a week.`;
  }
  return null;
}

/**
 * The week's last close: Friday's, or the last trading day before it when
 * Friday is a holiday. Candle times are on the exchange's clock.
 */
export function fridayClose(candles: Candle[], friday: string): number | null {
  const monday = addDays(friday, -4);
  let found: number | null = null;
  for (const candle of candles) {
    const date = new Date(candle.time * 1000).toISOString().slice(0, 10);
    if (date >= monday && date <= friday) found = candle.close;
  }
  return found;
}

export type Rating = "Bullseye" | "Great" | "Good" | "Close" | "Miss";

/** How far off a guess was, and the rating for it. */
export function score(prediction: Prediction): {
  error: number;
  rating: Rating;
  rightDirection: boolean;
} | null {
  const { actual, guess, priceThen } = prediction;
  if (actual === undefined) return null;
  const error = Math.abs(guess - actual) / actual;
  const rating: Rating =
    error <= 0.005
      ? "Bullseye"
      : error <= 0.01
        ? "Great"
        : error <= 0.02
          ? "Good"
          : error <= 0.05
            ? "Close"
            : "Miss";
  const guessedUp = guess > priceThen;
  const wentUp = actual > priceThen;
  return { error, rating, rightDirection: guessedUp === wentUp };
}

/** Totals across every scored guess. */
export function predictionStats(list: Prediction[]): {
  scored: number;
  averageError: number | null;
  bullseyes: number;
  rightDirection: number;
} {
  const results = list
    .map(score)
    .filter((result): result is NonNullable<typeof result> => result !== null);
  return {
    scored: results.length,
    averageError: results.length
      ? results.reduce((sum, result) => sum + result.error, 0) / results.length
      : null,
    bullseyes: results.filter((result) => result.rating === "Bullseye").length,
    rightDirection: results.filter((result) => result.rightDirection).length,
  };
}

const PREDICTIONS_KEY = "paper-predictions-v1";

export function loadPredictions(
  storage: Pick<Storage, "getItem">,
): Prediction[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(PREDICTIONS_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (item): item is Prediction =>
            typeof item?.symbol === "string" &&
            typeof item?.friday === "string" &&
            typeof item?.guess === "number" &&
            typeof item?.priceThen === "number",
        )
      : [];
  } catch {
    return [];
  }
}

export function savePredictions(
  storage: Pick<Storage, "setItem">,
  list: Prediction[],
): void {
  try {
    storage.setItem(PREDICTIONS_KEY, JSON.stringify(list));
  } catch {
    // Without storage, guesses last until the page closes.
  }
}
