import type { Candle } from "./marketApi";
import { bollinger, ema, macd, rsi, sma } from "./indicators";

/** The signal that opens a trade, checked on each candle's close. */
export type Entry =
  | { kind: "rsiBelow"; level: number }
  | { kind: "rsiAbove"; level: number }
  | { kind: "crossAboveSma"; period: number }
  | { kind: "crossBelowSma"; period: number }
  | { kind: "emaCrossUp" }
  | { kind: "emaCrossDown" }
  | { kind: "macdCrossUp" }
  | { kind: "macdCrossDown" }
  | { kind: "lowerBand" }
  | { kind: "upperBand" }
  | { kind: "breakout"; days: number }
  | { kind: "breakdown"; days: number };

export interface Strategy {
  side: "long" | "short";
  entry: Entry;
  /** Percent from the entry price, like 5 for 5%. */
  stopPercent?: number;
  targetPercent?: number;
  /** Close the trade after this many candles if neither the stop nor the target was hit. */
  maxHold?: number;
}

export interface PlanReading {
  strategy: Strategy | null;
  /** What the app understood, in plain words. */
  understood: string[];
  /** What it looked for and could not find, with a hint for how to say it. */
  missing: string[];
}

export function describeEntry(entry: Entry): string {
  switch (entry.kind) {
    case "rsiBelow":
      return `RSI 14 drops below ${entry.level}`;
    case "rsiAbove":
      return `RSI 14 rises above ${entry.level}`;
    case "crossAboveSma":
      return `price closes above its ${entry.period}-day average`;
    case "crossBelowSma":
      return `price closes below its ${entry.period}-day average`;
    case "emaCrossUp":
      return "EMA 9 crosses above EMA 21";
    case "emaCrossDown":
      return "EMA 9 crosses below EMA 21";
    case "macdCrossUp":
      return "MACD crosses above its signal line";
    case "macdCrossDown":
      return "MACD crosses below its signal line";
    case "lowerBand":
      return "price closes below the lower Bollinger Band";
    case "upperBand":
      return "price closes above the upper Bollinger Band";
    case "breakout":
      return `price closes above its ${entry.days}-day high`;
    case "breakdown":
      return `price closes below its ${entry.days}-day low`;
  }
}

const NUMBER = String.raw`(\d+(?:\.\d+)?)`;

function findEntry(text: string): Entry | null {
  const below = /\b(below|under|less than|drops? to|oversold|<)/;
  const above = /\b(above|over|more than|greater than|overbought|>)/;
  const rsiPart = text.match(new RegExp(String.raw`rsi[^.,;]*`));
  if (rsiPart) {
    const level = Number(rsiPart[0].match(/\d+(\.\d+)?/)?.[0] ?? NaN);
    if (above.test(rsiPart[0]) && !below.test(rsiPart[0])) {
      return { kind: "rsiAbove", level: level > 0 && level < 100 ? level : 70 };
    }
    return { kind: "rsiBelow", level: level > 0 && level < 100 ? level : 30 };
  }
  if (/golden cross/.test(text)) return { kind: "crossAboveSma", period: 200 };
  if (/death cross/.test(text)) return { kind: "crossBelowSma", period: 200 };
  if (/\bema\b/.test(text)) {
    return /\b(below|under|down)/.test(text)
      ? { kind: "emaCrossDown" }
      : { kind: "emaCrossUp" };
  }
  if (/\bmacd\b/.test(text)) {
    return /\b(below|under|down)/.test(text)
      ? { kind: "macdCrossDown" }
      : { kind: "macdCrossUp" };
  }
  if (/bollinger|\bband/.test(text)) {
    return /upper|top|above/.test(text)
      ? { kind: "upperBand" }
      : { kind: "lowerBand" };
  }
  const average = text.match(
    /(above|below|over|under)\s+(?:the\s+|its\s+)?(\d+)[- ]?(?:day\s+)?(?:sma|ma\b|moving average|average)/,
  );
  if (average) {
    const period = Number(average[2]);
    return /above|over/.test(average[1])
      ? { kind: "crossAboveSma", period }
      : { kind: "crossBelowSma", period };
  }
  const extreme = text.match(/(\d+)[- ]?day\s+(high|low)/);
  if (extreme || /break ?out|new high/.test(text)) {
    const days = extreme ? Number(extreme[1]) : 20;
    return extreme?.[2] === "low" || /break ?down|new low/.test(text)
      ? { kind: "breakdown", days }
      : { kind: "breakout", days };
  }
  return null;
}

function findPercent(text: string, words: string): number | undefined {
  const match = text.match(
    new RegExp(String.raw`(?:${words})[^\d.,;]{0,20}${NUMBER}\s*(?:%|percent)`),
  );
  const value = match ? Number(match[1]) : NaN;
  return value > 0 && value < 100 ? value : undefined;
}

/**
 * Reads a strategy written in plain words, like "Buy when RSI drops below 30,
 * stop loss 5%, take profit 10%, sell after 10 days".
 */
export function readPlan(description: string): PlanReading {
  const text = description.toLowerCase();
  const understood: string[] = [];
  const missing: string[] = [];

  const side = /\bshort\b/.test(text) ? "short" : "long";
  understood.push(
    side === "short"
      ? "Short the stock (profit when it falls)."
      : "Buy the stock (profit when it rises).",
  );

  const entry = findEntry(text);
  if (entry) {
    understood.push(`Enter the day after ${describeEntry(entry)}.`);
  } else {
    missing.push(
      'When to enter. Name a signal, like "RSI below 30", "price crosses above the 50-day average", "EMA 9 crosses EMA 21", "MACD cross", "lower Bollinger Band", or "20-day high".',
    );
  }

  const stopPercent = findPercent(text, "stop(?: loss)?|stop-loss");
  const targetPercent = findPercent(
    text,
    "take profit|take-profit|target|profit target|profit of|gain of|up",
  );
  const hold = text.match(
    /(?:after|hold(?: for| it for)?|for|max(?:imum)?(?: of)?)\s+(\d+)\s*(?:trading\s+)?(?:days?|candles?|bars?)/,
  );
  const maxHold = hold ? Number(hold[1]) : undefined;

  if (stopPercent) understood.push(`Stop loss ${stopPercent}% from the entry.`);
  else
    missing.push(
      'A stop loss, like "stop loss 5%". Without one, a loss can keep growing.',
    );
  if (targetPercent)
    understood.push(`Take profit ${targetPercent}% from the entry.`);
  else missing.push('A take profit, like "take profit 10%" (optional).');
  if (maxHold)
    understood.push(`Close after ${maxHold} days if neither is hit.`);
  if (!stopPercent && !targetPercent && !maxHold) {
    missing.push(
      'No way out of a trade, so each one stays open to the end of the test. Add a stop, a target, or "sell after 10 days".',
    );
  }

  return {
    strategy: entry
      ? { side, entry, stopPercent, targetPercent, maxHold }
      : null,
    understood,
    missing,
  };
}

// ---------- Running a strategy on past candles ----------

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  /** Profit as a share of the entry price, e.g. 0.05 for +5%. */
  returnFraction: number;
  reason: "stop" | "target" | "time" | "end";
  candlesHeld: number;
  /** A stop that filled worse than planned because the price opened past it. */
  gappedPastStop: boolean;
}

/** Whether each candle's close triggers the entry signal. */
function entrySignals(candles: Candle[], entry: Entry): boolean[] {
  const closes = candles.map((candle) => candle.close);
  const crossed = (
    a: Array<number | null>,
    b: Array<number | null>,
    up: boolean,
  ) =>
    closes.map((_, i) => {
      const [aNow, bNow, aBefore, bBefore] = [a[i], b[i], a[i - 1], b[i - 1]];
      if (aNow == null || bNow == null || aBefore == null || bBefore == null) {
        return false;
      }
      return up
        ? aBefore <= bBefore && aNow > bNow
        : aBefore >= bBefore && aNow < bNow;
    });
  const asSeries = closes as Array<number | null>;

  switch (entry.kind) {
    case "rsiBelow":
    case "rsiAbove": {
      const level = closes.map(() => entry.level);
      return crossed(rsi(closes), level, entry.kind === "rsiAbove");
    }
    case "crossAboveSma":
    case "crossBelowSma":
      return crossed(
        asSeries,
        sma(closes, entry.period),
        entry.kind === "crossAboveSma",
      );
    case "emaCrossUp":
    case "emaCrossDown":
      return crossed(
        ema(closes, 9),
        ema(closes, 21),
        entry.kind === "emaCrossUp",
      );
    case "macdCrossUp":
    case "macdCrossDown": {
      const lines = macd(closes);
      return crossed(lines.macd, lines.signal, entry.kind === "macdCrossUp");
    }
    case "lowerBand":
      return crossed(asSeries, bollinger(closes).lower, false);
    case "upperBand":
      return crossed(asSeries, bollinger(closes).upper, true);
    case "breakout":
    case "breakdown": {
      const up = entry.kind === "breakout";
      return candles.map((candle, i) => {
        if (i < entry.days) return false;
        const window = candles.slice(i - entry.days, i);
        return up
          ? candle.close > Math.max(...window.map((bar) => bar.high))
          : candle.close < Math.min(...window.map((bar) => bar.low));
      });
    }
  }
}

/**
 * Trades the strategy over past candles. A signal on a candle's close enters at
 * the next candle's open. Inside a candle, the stop is checked before the target
 * (the cautious guess, as in bar replay), and a price that opens past the stop
 * fills at the open.
 */
export function runBacktest(
  candles: Candle[],
  strategy: Strategy,
): BacktestTrade[] {
  const signals = entrySignals(candles, strategy.entry);
  const long = strategy.side === "long";
  const trades: BacktestTrade[] = [];
  let i = 0;
  while (i < candles.length - 1) {
    if (!signals[i]) {
      i++;
      continue;
    }
    const start = i + 1;
    const entryPrice = candles[start].open;
    const move = (percent: number | undefined, toward: 1 | -1) =>
      percent === undefined
        ? undefined
        : entryPrice * (1 + (toward * (long ? 1 : -1) * percent) / 100);
    const stop = move(strategy.stopPercent, -1);
    const target = move(strategy.targetPercent, 1);

    let exit: Omit<
      BacktestTrade,
      "entryTime" | "entryPrice" | "returnFraction"
    > | null = null;
    let j = start;
    for (; j < candles.length; j++) {
      const candle = candles[j];
      const held = j - start + 1;
      const pastStop =
        stop !== undefined && (long ? candle.low <= stop : candle.high >= stop);
      if (pastStop) {
        const gapped = long ? candle.open < stop : candle.open > stop;
        exit = {
          exitTime: candle.time,
          exitPrice: gapped ? candle.open : stop,
          reason: "stop",
          candlesHeld: held,
          gappedPastStop: gapped,
        };
        break;
      }
      const pastTarget =
        target !== undefined &&
        (long ? candle.high >= target : candle.low <= target);
      if (pastTarget) {
        const gapped = long ? candle.open > target : candle.open < target;
        exit = {
          exitTime: candle.time,
          exitPrice: gapped ? candle.open : target,
          reason: "target",
          candlesHeld: held,
          gappedPastStop: false,
        };
        break;
      }
      if (strategy.maxHold !== undefined && held >= strategy.maxHold) {
        exit = {
          exitTime: candle.time,
          exitPrice: candle.close,
          reason: "time",
          candlesHeld: held,
          gappedPastStop: false,
        };
        break;
      }
    }
    if (!exit) {
      const last = candles[candles.length - 1];
      j = candles.length - 1;
      exit = {
        exitTime: last.time,
        exitPrice: last.close,
        reason: "end",
        candlesHeld: j - start + 1,
        gappedPastStop: false,
      };
    }
    const change = (exit.exitPrice - entryPrice) / entryPrice;
    trades.push({
      entryTime: candles[start].time,
      entryPrice,
      returnFraction: long ? change : -change,
      ...exit,
    });
    i = j + 1;
  }
  return trades;
}

// ---------- Results and loopholes ----------

/** How much history a test runs over, and the chart timeframe that fetches it. */
export const PERIODS = {
  "1y": {
    timeframe: "1D",
    span: "the past year",
    candles: "one year of daily candles",
  },
  "5y": {
    timeframe: "5Y",
    span: "the past 5 years",
    candles: "five years of daily candles",
  },
} as const;

export type TestPeriod = keyof typeof PERIODS;

/** At most this many strategies are compared at once: one for each weekday. */
export const MAX_STRATEGIES = 5;

export interface StockResult {
  symbol: string;
  trades: BacktestTrade[];
  winRate: number | null;
  /** Each trade's return added up (one trade at a time, same size each). */
  totalReturn: number;
  buyAndHold: number;
  /** The biggest fall from a high point of the running total, as a fraction. */
  worstDrop: number;
  longestLosingStreak: number;
}

export function summarize(
  symbol: string,
  candles: Candle[],
  trades: BacktestTrade[],
): StockResult {
  let total = 0;
  let peak = 0;
  let worstDrop = 0;
  let streak = 0;
  let longestLosingStreak = 0;
  for (const trade of trades) {
    total += trade.returnFraction;
    peak = Math.max(peak, total);
    worstDrop = Math.max(worstDrop, peak - total);
    streak = trade.returnFraction < 0 ? streak + 1 : 0;
    longestLosingStreak = Math.max(longestLosingStreak, streak);
  }
  const wins = trades.filter((trade) => trade.returnFraction > 0).length;
  const first = candles[0]?.close ?? 0;
  const last = candles[candles.length - 1]?.close ?? 0;
  return {
    symbol,
    trades,
    winRate: trades.length ? wins / trades.length : null,
    totalReturn: total,
    buyAndHold: first ? (last - first) / first : 0,
    worstDrop,
    longestLosingStreak,
  };
}

const percent = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;

export interface Loophole {
  severity: "warning" | "note";
  text: string;
}

/** Weak spots in a strategy, found from its results across every stock tested. */
export function findLoopholes(
  strategy: Strategy,
  results: StockResult[],
  period: TestPeriod = "1y",
): Loophole[] {
  const found: Loophole[] = [];
  const warn = (text: string) => found.push({ severity: "warning", text });
  const trades = results.flatMap((result) => result.trades);

  const silent = results.filter((result) => result.trades.length === 0);
  if (silent.length) {
    warn(
      `The rule never fired on ${silent.map((result) => result.symbol).join(", ")} in ${PERIODS[period].span}, so the test says nothing about ${silent.length === 1 ? "it" : "them"}.`,
    );
  }
  if (trades.length > 0 && trades.length < 10) {
    warn(
      `Only ${trades.length} trade${trades.length === 1 ? "" : "s"} in total. That is too few to tell skill from luck; test more stocks.`,
    );
  }

  const beaten = results.filter(
    (result) => result.trades.length && result.buyAndHold > result.totalReturn,
  );
  if (beaten.length) {
    warn(
      `Just buying and holding did better on ${beaten
        .map(
          (result) =>
            `${result.symbol} (${percent(result.buyAndHold)} vs your ${percent(result.totalReturn)})`,
        )
        .join(", ")}.`,
    );
  }

  const winners = results.filter((result) => result.totalReturn > 0);
  const losers = results.filter(
    (result) => result.trades.length && result.totalReturn < 0,
  );
  if (winners.length && losers.length) {
    warn(
      `It made money on ${winners.map((result) => result.symbol).join(", ")} but lost on ${losers.map((result) => result.symbol).join(", ")}. It may only suit some stocks.`,
    );
  }

  const gains = trades.filter((trade) => trade.returnFraction > 0);
  const totalGain = gains.reduce((sum, trade) => sum + trade.returnFraction, 0);
  const best = Math.max(0, ...gains.map((trade) => trade.returnFraction));
  if (gains.length >= 2 && best > totalGain / 2) {
    warn(
      `One trade (${percent(best)}) made more than half of all the gains. Without it, the results look very different.`,
    );
  }

  const stops = trades.filter((trade) => trade.reason === "stop");
  const quickStops = stops.filter((trade) => trade.candlesHeld <= 2);
  if (stops.length >= 3 && quickStops.length / stops.length >= 0.4) {
    warn(
      `${quickStops.length} of ${stops.length} stops were hit within 2 days. The stop may be too tight for this stock's normal swings.`,
    );
  }
  const gapped = trades.filter((trade) => trade.gappedPastStop);
  if (gapped.length) {
    warn(
      `${gapped.length} trade${gapped.length === 1 ? "" : "s"} opened past the stop overnight and lost more than planned (worst ${percent(Math.min(...gapped.map((trade) => trade.returnFraction)))}).`,
    );
  }
  if (strategy.stopPercent === undefined && trades.length) {
    const worst = Math.min(...trades.map((trade) => trade.returnFraction));
    if (worst < 0) {
      warn(`There is no stop loss: the worst trade lost ${percent(-worst)}.`);
    }
  }
  if (trades.some((trade) => trade.reason === "end")) {
    found.push({
      severity: "note",
      text: "Some trades were still open when the test ended, so their result is unfinished.",
    });
  }

  const deepest = results.reduce<StockResult | null>(
    (worst, result) =>
      !worst || result.worstDrop > worst.worstDrop ? result : worst,
    null,
  );
  if (deepest && deepest.worstDrop >= 0.15) {
    warn(
      `At its worst on ${deepest.symbol}, the strategy was down ${percent(deepest.worstDrop)} from its best point. Could you keep following the plan through that?`,
    );
  }
  const streaky = results.find((result) => result.longestLosingStreak >= 4);
  if (streaky) {
    warn(
      `${streaky.longestLosingStreak} losing trades in a row on ${streaky.symbol}. Many traders give up on a plan after a streak like that.`,
    );
  }

  found.push({
    severity: "note",
    text: `Tested on ${PERIODS[period].candles}, one trade at a time, with no fees. Past results don't promise future ones.`,
  });
  return found;
}

/** One strategy's results across every stock, for the comparison table. */
export interface StrategyScore {
  trades: number;
  winRate: number | null;
  averageTrade: number | null;
  /** Stocks where the strategy did better than buying and holding. */
  beatHold: number;
  stocksTested: number;
  worstDrop: number;
}

export function scoreStrategy(results: StockResult[]): StrategyScore {
  const trades = results.flatMap((result) => result.trades);
  const wins = trades.filter((trade) => trade.returnFraction > 0).length;
  const total = trades.reduce((sum, trade) => sum + trade.returnFraction, 0);
  return {
    trades: trades.length,
    winRate: trades.length ? wins / trades.length : null,
    averageTrade: trades.length ? total / trades.length : null,
    beatHold: results.filter(
      (result) =>
        result.trades.length && result.totalReturn > result.buyAndHold,
    ).length,
    stocksTested: results.length,
    worstDrop: Math.max(0, ...results.map((result) => result.worstDrop)),
  };
}
