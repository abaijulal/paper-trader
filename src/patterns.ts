import type { Candle } from "./marketApi";

export type PatternBias = "bullish" | "bearish" | "neutral";

export interface CandlePattern {
  /** Index of the candle that completes the pattern. */
  index: number;
  name: string;
  bias: PatternBias;
}

/** How many candles back to look when judging the trend and a "normal" candle size. */
const LOOKBACK = 10;

/** Candles smaller than this share of the recent average range are too small to read. */
const MIN_RANGE_SHARE = 0.5;

const body = (bar: Candle) => Math.abs(bar.close - bar.open);
const range = (bar: Candle) => bar.high - bar.low;
const upperWick = (bar: Candle) => bar.high - Math.max(bar.open, bar.close);
const lowerWick = (bar: Candle) => Math.min(bar.open, bar.close) - bar.low;
const isGreen = (bar: Candle) => bar.close > bar.open;
const isRed = (bar: Candle) => bar.close < bar.open;

/** The pattern formed by the candle at `index`, if any (strongest first). */
function patternAt(
  bars: Candle[],
  index: number,
): Omit<CandlePattern, "index"> | null {
  const bar = bars[index];
  const previous = bars[index - 1];
  const recent = bars.slice(index - LOOKBACK, index);
  const averageRange =
    recent.reduce((sum, item) => sum + range(item), 0) / recent.length;
  if (range(bar) === 0 || range(bar) < averageRange * MIN_RANGE_SHARE) {
    return null;
  }
  const trend = previous.close - bars[index - LOOKBACK].close;

  if (
    isRed(previous) &&
    isGreen(bar) &&
    bar.open <= previous.close &&
    bar.close >= previous.open &&
    body(bar) > body(previous) &&
    trend < 0
  ) {
    return { name: "Bullish engulfing", bias: "bullish" };
  }
  if (
    isGreen(previous) &&
    isRed(bar) &&
    bar.open >= previous.close &&
    bar.close <= previous.open &&
    body(bar) > body(previous) &&
    trend > 0
  ) {
    return { name: "Bearish engulfing", bias: "bearish" };
  }
  if (body(bar) <= range(bar) * 0.1) {
    return { name: "Doji", bias: "neutral" };
  }
  const longWick = (wick: number) => wick >= body(bar) * 2;
  const shortWick = (wick: number) => wick <= range(bar) * 0.15;
  if (longWick(lowerWick(bar)) && shortWick(upperWick(bar)) && trend < 0) {
    return { name: "Hammer", bias: "bullish" };
  }
  if (longWick(upperWick(bar)) && shortWick(lowerWick(bar)) && trend > 0) {
    return { name: "Shooting star", bias: "bearish" };
  }
  return null;
}

/** Classic one- and two-candle patterns: engulfing, hammer, shooting star, and doji. */
export function findPatterns(bars: Candle[]): CandlePattern[] {
  const found: CandlePattern[] = [];
  for (let index = LOOKBACK; index < bars.length; index++) {
    const pattern = patternAt(bars, index);
    if (pattern) found.push({ index, ...pattern });
  }
  return found;
}
