import type { Candle } from "./marketApi";

export type PatternBias = "bullish" | "bearish" | "neutral";

export interface CandlePattern {
  /** Index of the candle that completes the pattern. */
  index: number;
  name: string;
  bias: PatternBias;
}

/** Every pattern the detector can name, in the order the quiz and cheat sheet list them. */
export const PATTERN_NAMES = [
  "Hammer",
  "Shooting star",
  "Doji",
  "Bullish engulfing",
  "Bearish engulfing",
  "Inverted hammer",
  "Hanging man",
  "Bullish marubozu",
  "Bearish marubozu",
  "Bullish harami",
  "Bearish harami",
  "Piercing line",
  "Dark cloud cover",
  "Morning star",
  "Evening star",
  "Three white soldiers",
  "Three black crows",
] as const;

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
const middle = (bar: Candle) => (bar.open + bar.close) / 2;
const top = (bar: Candle) => Math.max(bar.open, bar.close);
const bottom = (bar: Candle) => Math.min(bar.open, bar.close);

type Found = Omit<CandlePattern, "index">;

/** Three-candle patterns finishing at `index`. `trend` is the move before the first of them. */
function threeCandle(
  bars: Candle[],
  index: number,
  big: number,
  trend: number,
): Found | null {
  const [first, second, third] = bars.slice(index - 2, index + 1);
  // Stars: a big candle, a small pause, then a big candle back the other way.
  const pause = body(second) <= body(first) * 0.3;
  if (
    isRed(first) &&
    body(first) >= big &&
    pause &&
    top(second) <= first.close + body(first) * 0.2 &&
    isGreen(third) &&
    third.close > middle(first) &&
    trend < 0
  ) {
    return { name: "Morning star", bias: "bullish" };
  }
  if (
    isGreen(first) &&
    body(first) >= big &&
    pause &&
    bottom(second) >= first.close - body(first) * 0.2 &&
    isRed(third) &&
    third.close < middle(first) &&
    trend > 0
  ) {
    return { name: "Evening star", bias: "bearish" };
  }
  // Soldiers and crows: three solid candles the same way, each opening inside the last.
  const solid = (bar: Candle) =>
    body(bar) >= range(bar) * 0.5 && body(bar) >= big * 0.6;
  const all = [first, second, third];
  if (
    all.every((bar) => isGreen(bar) && solid(bar)) &&
    second.open >= first.open &&
    second.open <= first.close &&
    third.open >= second.open &&
    third.open <= second.close &&
    third.close > second.close &&
    second.close > first.close &&
    trend < 0
  ) {
    return { name: "Three white soldiers", bias: "bullish" };
  }
  if (
    all.every((bar) => isRed(bar) && solid(bar)) &&
    second.open <= first.open &&
    second.open >= first.close &&
    third.open <= second.open &&
    third.open >= second.close &&
    third.close < second.close &&
    second.close < first.close &&
    trend > 0
  ) {
    return { name: "Three black crows", bias: "bearish" };
  }
  return null;
}

/** Two-candle patterns finishing at `index`. */
function twoCandle(
  previous: Candle,
  bar: Candle,
  big: number,
  trend: number,
): Found | null {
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
  // Piercing line and dark cloud: open past the last close, then win back over half its body.
  if (
    isRed(previous) &&
    body(previous) >= big &&
    isGreen(bar) &&
    bar.open < previous.close &&
    bar.close > middle(previous) &&
    bar.close < previous.open &&
    trend < 0
  ) {
    return { name: "Piercing line", bias: "bullish" };
  }
  if (
    isGreen(previous) &&
    body(previous) >= big &&
    isRed(bar) &&
    bar.open > previous.close &&
    bar.close < middle(previous) &&
    bar.close > previous.open &&
    trend > 0
  ) {
    return { name: "Dark cloud cover", bias: "bearish" };
  }
  return null;
}

/**
 * Harami: a small candle tucked inside the big body before it. Checked last,
 * so a hammer or doji that also sits inside keeps its stronger name.
 */
function harami(
  previous: Candle,
  bar: Candle,
  big: number,
  trend: number,
): Found | null {
  const inside =
    body(bar) <= body(previous) * 0.5 &&
    body(bar) >= big * 0.15 &&
    top(bar) <= top(previous) &&
    bottom(bar) >= bottom(previous);
  if (
    isRed(previous) &&
    body(previous) >= big &&
    isGreen(bar) &&
    inside &&
    trend < 0
  ) {
    return { name: "Bullish harami", bias: "bullish" };
  }
  if (
    isGreen(previous) &&
    body(previous) >= big &&
    isRed(bar) &&
    inside &&
    trend > 0
  ) {
    return { name: "Bearish harami", bias: "bearish" };
  }
  return null;
}

/** One-candle patterns. Skips candles too small to read. */
function oneCandle(
  bar: Candle,
  averageRange: number,
  trend: number,
): Found | null {
  if (range(bar) === 0 || range(bar) < averageRange * MIN_RANGE_SHARE) {
    return null;
  }
  if (body(bar) <= range(bar) * 0.1) {
    return { name: "Doji", bias: "neutral" };
  }
  // Marubozu: a big candle that's nearly all body, with almost no wicks.
  if (body(bar) >= range(bar) * 0.9 && range(bar) >= averageRange * 1.2) {
    return isGreen(bar)
      ? { name: "Bullish marubozu", bias: "bullish" }
      : { name: "Bearish marubozu", bias: "bearish" };
  }
  const longWick = (wick: number) => wick >= body(bar) * 2;
  const shortWick = (wick: number) => wick <= range(bar) * 0.15;
  // The same shape means opposite things depending on the trend before it.
  if (longWick(lowerWick(bar)) && shortWick(upperWick(bar))) {
    if (trend < 0) return { name: "Hammer", bias: "bullish" };
    if (trend > 0) return { name: "Hanging man", bias: "bearish" };
  }
  if (longWick(upperWick(bar)) && shortWick(lowerWick(bar))) {
    if (trend > 0) return { name: "Shooting star", bias: "bearish" };
    if (trend < 0) return { name: "Inverted hammer", bias: "bullish" };
  }
  return null;
}

/** The pattern finished by the candle at `index`, if any (longest patterns first). */
function patternAt(bars: Candle[], index: number): Found | null {
  const bar = bars[index];
  const previous = bars[index - 1];
  const recent = bars.slice(index - LOOKBACK, index);
  const averageRange =
    recent.reduce((sum, item) => sum + range(item), 0) / recent.length;
  /** A "big" body for the first candle of a two- or three-candle pattern. */
  const big = averageRange * 0.6;
  const trendBefore = (candlesBack: number) =>
    bars[index - candlesBack].close - bars[index - LOOKBACK].close;
  return (
    (index >= LOOKBACK + 2
      ? threeCandle(bars, index, big, trendBefore(3))
      : null) ??
    twoCandle(previous, bar, big, trendBefore(1)) ??
    oneCandle(bar, averageRange, trendBefore(1)) ??
    harami(previous, bar, big, trendBefore(1))
  );
}

/** Classic one-, two-, and three-candle patterns (see PATTERN_NAMES). */
export function findPatterns(bars: Candle[]): CandlePattern[] {
  const found: CandlePattern[] = [];
  for (let index = LOOKBACK; index < bars.length; index++) {
    const pattern = patternAt(bars, index);
    if (pattern) found.push({ index, ...pattern });
  }
  return found;
}
