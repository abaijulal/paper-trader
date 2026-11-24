/** Classic technical indicators, computed from closing prices (oldest first). */

/** Simple moving average of the last `period` values at each point (null until there are enough). */
export function sma(values: number[], period: number): Array<number | null> {
  let sum = 0;
  return values.map((value, index) => {
    sum += value;
    if (index >= period) sum -= values[index - period];
    return index >= period - 1 ? sum / period : null;
  });
}

/** Exponential moving average, seeded with the simple average of the first `period` values. */
export function ema(values: number[], period: number): Array<number | null> {
  const weight = 2 / (period + 1);
  const result: Array<number | null> = [];
  let previous: number | null = null;
  values.forEach((value, index) => {
    if (index < period - 1) {
      result.push(null);
      return;
    }
    if (previous === null) {
      previous =
        values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
    } else {
      previous = value * weight + previous * (1 - weight);
    }
    result.push(previous);
  });
  return result;
}

/** Relative Strength Index (Wilder's smoothing): below 30 is "oversold", above 70 "overbought". */
export function rsi(closes: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = [null];
  let averageGain = 0;
  let averageLoss = 0;
  for (let index = 1; index < closes.length; index++) {
    const change = closes[index] - closes[index - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    if (index <= period) {
      averageGain += gain / period;
      averageLoss += loss / period;
      if (index < period) {
        result.push(null);
        continue;
      }
    } else {
      averageGain = (averageGain * (period - 1) + gain) / period;
      averageLoss = (averageLoss * (period - 1) + loss) / period;
    }
    result.push(
      averageLoss === 0 ? 100 : 100 - 100 / (1 + averageGain / averageLoss),
    );
  }
  return result;
}

export interface Macd {
  macd: Array<number | null>;
  signal: Array<number | null>;
}

/** MACD (12/26 EMAs) and its 9-period signal line. */
export function macd(closes: number[]): Macd {
  const fast = ema(closes, 12);
  const slow = ema(closes, 26);
  const line = closes.map((_, index) => {
    const a = fast[index];
    const b = slow[index];
    return a === null || b === null ? null : a - b;
  });
  const firstValue = line.findIndex((value) => value !== null);
  const signalPart =
    firstValue < 0 ? [] : ema(line.slice(firstValue) as number[], 9);
  const signal = [
    ...Array<null>(Math.max(firstValue, 0)).fill(null),
    ...signalPart,
  ];
  return { macd: line, signal };
}

/** Whether `a` crossed above or below `b` within the last `lookback` points, and how long ago. */
export function recentCross(
  a: Array<number | null>,
  b: Array<number | null>,
  lookback: number,
): { direction: "above" | "below"; barsAgo: number } | null {
  const last = a.length - 1;
  for (let barsAgo = 0; barsAgo < lookback; barsAgo++) {
    const now = last - barsAgo;
    const before = now - 1;
    const [aNow, bNow, aBefore, bBefore] = [
      a[now],
      b[now],
      a[before],
      b[before],
    ];
    if (aNow == null || bNow == null || aBefore == null || bBefore == null) {
      return null;
    }
    if (aBefore <= bBefore && aNow > bNow)
      return { direction: "above", barsAgo };
    if (aBefore >= bBefore && aNow < bNow)
      return { direction: "below", barsAgo };
  }
  return null;
}

export const lastValue = <T>(values: Array<T | null>): T | null =>
  values.length ? values[values.length - 1] : null;

export interface Bands {
  upper: Array<number | null>;
  middle: Array<number | null>;
  lower: Array<number | null>;
}

/** Bollinger Bands: a 20-period average with lines 2 standard deviations above and below. */
export function bollinger(closes: number[], period = 20, width = 2): Bands {
  const middle = sma(closes, period);
  const upper: Array<number | null> = [];
  const lower: Array<number | null> = [];
  closes.forEach((_, index) => {
    const mean = middle[index];
    if (mean === null) {
      upper.push(null);
      lower.push(null);
      return;
    }
    const window = closes.slice(index - period + 1, index + 1);
    const deviation = Math.sqrt(
      window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / period,
    );
    upper.push(mean + width * deviation);
    lower.push(mean - width * deviation);
  });
  return { upper, middle, lower };
}

export interface PriceBar {
  /** Seconds, in the exchange's local time. */
  time: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Volume-weighted average price, restarting each trading day (for intraday candles). */
export function vwap(bars: PriceBar[]): Array<number | null> {
  let day = -1;
  let priceVolume = 0;
  let totalVolume = 0;
  return bars.map((bar) => {
    const barDay = Math.floor(bar.time / 86400);
    if (barDay !== day) {
      day = barDay;
      priceVolume = 0;
      totalVolume = 0;
    }
    const typical = (bar.high + bar.low + bar.close) / 3;
    priceVolume += typical * bar.volume;
    totalVolume += bar.volume;
    return totalVolume > 0 ? priceVolume / totalVolume : null;
  });
}

/**
 * VWAP from a chosen candle on, without the daily restart: the average price
 * paid, weighted by volume, by everyone who traded since `anchorTime`. Null
 * before the anchor, and everywhere when the anchor is before the first bar
 * (the volume before it is missing, so the average would be wrong).
 */
export function anchoredVwap(
  bars: PriceBar[],
  anchorTime: number,
): Array<number | null> {
  if (bars.length === 0 || anchorTime < bars[0].time) {
    return bars.map(() => null);
  }
  let priceVolume = 0;
  let totalVolume = 0;
  return bars.map((bar) => {
    if (bar.time < anchorTime) return null;
    const typical = (bar.high + bar.low + bar.close) / 3;
    priceVolume += typical * bar.volume;
    totalVolume += bar.volume;
    return totalVolume > 0 ? priceVolume / totalVolume : null;
  });
}
