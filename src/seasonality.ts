import type { Candle } from "./marketApi";

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export interface PeriodStat {
  label: string;
  /** Average move, as a fraction (0.02 is +2%). */
  average: number | null;
  /** How many of the periods were up, and how many there were. */
  up: number;
  count: number;
}

/** YYYY-MM-DD of a daily candle (its time is midnight on the exchange's clock). */
const dateOf = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

function stat(label: string, moves: number[]): PeriodStat {
  return {
    label,
    average: moves.length
      ? moves.reduce((sum, move) => sum + move, 0) / moves.length
      : null,
    up: moves.filter((move) => move > 0).length,
    count: moves.length,
  };
}

/**
 * Each calendar month's move: its last close against the previous month's
 * last close. The first month in the data has nothing to compare with, and
 * the current (unfinished) month is left out.
 */
export function monthlyMoves(
  candles: Candle[],
  today: string,
): { month: string; move: number }[] {
  const lastClose = new Map<string, number>();
  for (const candle of candles) {
    lastClose.set(dateOf(candle).slice(0, 7), candle.close);
  }
  const months = [...lastClose.keys()].sort();
  const moves: { month: string; move: number }[] = [];
  for (let i = 1; i < months.length; i++) {
    if (months[i] >= today.slice(0, 7)) continue;
    moves.push({
      month: months[i],
      move: lastClose.get(months[i])! / lastClose.get(months[i - 1])! - 1,
    });
  }
  return moves;
}

/** Average move and up-years for each calendar month. */
export function monthStats(candles: Candle[], today: string): PeriodStat[] {
  const moves = monthlyMoves(candles, today);
  return MONTHS.map((label, index) =>
    stat(
      label,
      moves
        .filter((item) => Number(item.month.slice(5)) === index + 1)
        .map((item) => item.move),
    ),
  );
}

/** Average daily move and up-days for each weekday. */
export function weekdayStats(candles: Candle[]): PeriodStat[] {
  const byDay: number[][] = WEEKDAYS.map(() => []);
  for (let i = 1; i < candles.length; i++) {
    const weekday = new Date(candles[i].time * 1000).getUTCDay(); // 1 is Monday
    if (weekday >= 1 && weekday <= 5) {
      byDay[weekday - 1].push(candles[i].close / candles[i - 1].close - 1);
    }
  }
  return WEEKDAYS.map((label, index) => stat(label, byDay[index]));
}

/** The best and worst months by average, ignoring months with no data. */
export function bestAndWorst(
  stats: PeriodStat[],
): { best: PeriodStat; worst: PeriodStat } | null {
  const counted = stats.filter((item) => item.average !== null);
  if (counted.length === 0) return null;
  const sorted = [...counted].sort((a, b) => b.average! - a.average!);
  return { best: sorted[0], worst: sorted[sorted.length - 1] };
}
