import type { Trade } from "./portfolio";

/** One day's trading: realized P&L and how many trades were made. */
export interface DayResult {
  pnl: number;
  trades: number;
  /** Trades that locked in a profit or loss (sells, covers, expiries). */
  closed: number;
}

const DAY_MS = 86_400_000;

/** The New York date (YYYY-MM-DD) of a time in milliseconds. */
export const tradeDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/** Realized P&L and trade counts for every day that had trades. */
export function dailyResults(trades: Trade[]): Map<string, DayResult> {
  const days = new Map<string, DayResult>();
  for (const trade of trades) {
    const date = tradeDate(trade.time);
    const day = days.get(date) ?? { pnl: 0, trades: 0, closed: 0 };
    day.trades++;
    if (trade.realizedPnl !== undefined) {
      day.pnl += trade.realizedPnl;
      day.closed++;
    }
    days.set(date, day);
  }
  return days;
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/**
 * The weeks to draw for a month (`YYYY-MM`), Monday first. Days outside the
 * month are null so the grid lines up.
 */
export function monthWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weeks: (string | null)[][] = [];
  let week: (string | null)[] = Array.from({ length: weekday }, () => null);
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) {
    week.push(date);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) {
    weeks.push([
      ...week,
      ...Array.from({ length: 7 - week.length }, () => null),
    ]);
  }
  return weeks;
}

export const shiftMonth = (month: string, months: number) => {
  const [year, number] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, number - 1 + months, 1));
  return shifted.toISOString().slice(0, 7);
};

export interface MonthSummary {
  pnl: number;
  greenDays: number;
  redDays: number;
  best: { date: string; pnl: number } | null;
  worst: { date: string; pnl: number } | null;
}

/** Totals for the days in `month` (YYYY-MM) that closed trades. */
export function monthSummary(
  days: Map<string, DayResult>,
  month: string,
): MonthSummary {
  const inMonth = [...days]
    .filter(([date, day]) => date.startsWith(month) && day.closed > 0)
    .map(([date, day]) => ({ date, pnl: day.pnl }));
  const byPnl = [...inMonth].sort((a, b) => b.pnl - a.pnl);
  const green = inMonth.filter((day) => day.pnl > 0.005);
  const red = inMonth.filter((day) => day.pnl < -0.005);
  return {
    pnl: inMonth.reduce((sum, day) => sum + day.pnl, 0),
    greenDays: green.length,
    redDays: red.length,
    best: green.length ? byPnl[0] : null,
    worst: red.length ? byPnl[byPnl.length - 1] : null,
  };
}

/**
 * How strongly to color a day, from 0 to 1: its P&L against the biggest
 * day in the month, so one big day doesn't wash out the rest entirely.
 */
export function intensity(pnl: number, biggest: number): number {
  if (biggest <= 0 || pnl === 0) return 0;
  return Math.min(1, 0.25 + 0.75 * Math.sqrt(Math.abs(pnl) / biggest));
}
