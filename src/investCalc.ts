import type { Candle } from "./marketApi";

/** One day on the "what if I'd invested" chart. */
export interface InvestPoint {
  time: number;
  /** What the shares bought so far are worth at that day's close. */
  value: number;
  /** How much money had been put in by then. */
  invested: number;
}

export interface InvestResult {
  points: InvestPoint[];
  value: number;
  invested: number;
  gain: number;
  /** Gain as a share of what was put in. */
  returnFraction: number;
  shares: number;
  buys: number;
  /** The first day money went in, YYYY-MM-DD. */
  startDate: string;
}

export type InvestMode = "once" | "monthly";

const dateOf = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/** Why a plan can't be worked out, or null if it can. */
export function planProblem(amount: number, start: string): string | null {
  if (!Number.isFinite(amount) || amount <= 0) {
    return "Type an amount to invest, like 100.";
  }
  if (amount > 10_000_000) return "Pick an amount under $10 million.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return "Pick a start date.";
  return null;
}

/**
 * Buys `amount` on the first trading day on or after `start` (and, for
 * monthly, on the first trading day of every month after), at that day's
 * close, holding everything to the last candle. Fractional shares are
 * allowed, and dividends aren't counted. Null if no candle is on or after
 * `start`.
 */
export function simulateInvesting(
  candles: Candle[],
  start: string,
  amount: number,
  mode: InvestMode,
): InvestResult | null {
  const first = candles.findIndex((candle) => dateOf(candle) >= start);
  if (first < 0) return null;
  let shares = 0;
  let invested = 0;
  let buys = 0;
  let lastMonth = "";
  const points: InvestPoint[] = [];
  for (let i = first; i < candles.length; i++) {
    const candle = candles[i];
    const month = dateOf(candle).slice(0, 7);
    const buyToday = i === first || (mode === "monthly" && month !== lastMonth);
    if (buyToday && candle.close > 0) {
      shares += amount / candle.close;
      invested += amount;
      buys++;
    }
    lastMonth = month;
    points.push({ time: candle.time, value: shares * candle.close, invested });
  }
  const value = points[points.length - 1].value;
  return {
    points,
    value,
    invested,
    gain: value - invested,
    returnFraction: invested > 0 ? value / invested - 1 : 0,
    shares,
    buys,
    startDate: dateOf(candles[first]),
  };
}
