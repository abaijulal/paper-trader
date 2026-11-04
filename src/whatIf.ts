import type { Candle } from "./marketApi";

/** One "what if you had…" line for a closed trade. */
export interface WhatIf {
  label: string;
  /** Profit or loss the trade would have made. */
  pnl: number;
  /** pnl minus what it actually made: positive means that would have been better. */
  difference: number;
  /** When that exit would have happened (seconds since 1970). */
  time: number;
}

export interface TradeToReview {
  /** false for a short. */
  long: boolean;
  quantity: number;
  entryPrice: number;
  exitPrice: number;
  /** Seconds since 1970 (real time, as trades are stored). */
  closedAt: number;
  takeProfit?: number;
  stopLoss?: number;
}

/** The YYYY-MM-DD day in New York, where the market trades, for a real time. */
export const newYorkDay = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-CA", {
    timeZone: "America/New_York",
  });

/**
 * Candle times from the server are New York clock times written as if they
 * were UTC (so the chart's axis reads 9:30 to 4:00). This converts a real
 * time to that same clock, so trades and candles can be compared.
 */
export function toNewYorkClock(seconds: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(new Date(seconds * 1000))
      .map((part) => [part.type, Number(part.value)]),
  );
  return (
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ) / 1000
  );
}

/** The day of a candle time (already on the New York clock). */
const candleDay = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 10);

/**
 * What the trade would have made with a different exit, using the candles
 * after it was closed on the same trading day. Result times are on the New
 * York clock, like the candles.
 */
export function whatIfs(trade: TradeToReview, candles: Candle[]): WhatIf[] {
  const closedAt = toNewYorkClock(trade.closedAt);
  const day = candleDay(closedAt);
  const after = candles.filter(
    (candle) => candle.time > closedAt && candleDay(candle.time) === day,
  );
  if (after.length === 0) return [];
  const direction = trade.long ? 1 : -1;
  const pnlAt = (price: number) =>
    (price - trade.entryPrice) * trade.quantity * direction;
  const actual = pnlAt(trade.exitPrice);
  const line = (label: string, price: number, time: number): WhatIf => ({
    label,
    pnl: pnlAt(price),
    difference: pnlAt(price) - actual,
    time,
  });
  const results: WhatIf[] = [];

  for (const minutes of [30, 60]) {
    const later = after.find(
      (candle) => candle.time >= closedAt + minutes * 60,
    );
    if (later) {
      results.push(
        line(
          `Held ${minutes === 60 ? "1 hour" : "30 minutes"} longer`,
          later.close,
          later.time,
        ),
      );
    }
  }

  const close = after[after.length - 1];
  results.push(line("Held to the end of the day", close.close, close.time));

  // The best and worst prices it reached afterwards, for this side of the trade.
  const best = after.reduce((a, b) =>
    (trade.long ? b.high > a.high : b.low < a.low) ? b : a,
  );
  results.push(
    line(
      "Sold at the best price later that day",
      trade.long ? best.high : best.low,
      best.time,
    ),
  );
  const worst = after.reduce((a, b) =>
    (trade.long ? b.low < a.low : b.high > a.high) ? b : a,
  );
  results.push(
    line(
      "Sold at the worst price later that day",
      trade.long ? worst.low : worst.high,
      worst.time,
    ),
  );

  const { takeProfit, stopLoss } = trade;
  if (takeProfit !== undefined) {
    const reached = after.find((candle) =>
      trade.long ? candle.high >= takeProfit : candle.low <= takeProfit,
    );
    if (reached) {
      results.push(
        line("Waited for your take-profit target", takeProfit, reached.time),
      );
    }
  }
  if (stopLoss !== undefined) {
    const hit = after.find((candle) =>
      trade.long ? candle.low <= stopLoss : candle.high >= stopLoss,
    );
    if (hit) {
      results.push(line("Held until your stop loss hit", stopLoss, hit.time));
    }
  }
  return results;
}

/** A one-line lesson from the what-ifs, in plain words. */
export function takeaway(results: WhatIf[], actual: number): string {
  if (results.length === 0) {
    return "You closed at the end of the day, so there's nothing after it to compare.";
  }
  const best = results.find((item) =>
    item.label.startsWith("Sold at the best"),
  );
  const dayEnd = results.find((item) =>
    item.label.startsWith("Held to the end"),
  );
  if (
    dayEnd &&
    dayEnd.difference > Math.abs(actual) * 0.5 &&
    dayEnd.difference > 1
  ) {
    return "Price kept moving your way after you sold. A take-profit target, or moving your stop up, might let winners run longer.";
  }
  if (dayEnd && dayEnd.difference < -1) {
    return "Selling when you did saved money compared with holding to the end of the day.";
  }
  if (best && best.difference <= 1) {
    return "You sold close to the best price it reached for the rest of the day.";
  }
  return "Holding longer wouldn't have changed much. The timing was reasonable.";
}
