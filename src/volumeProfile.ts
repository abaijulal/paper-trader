import type { Candle } from "./marketApi";

/** How many price rows the profile splits the range into. */
export const PROFILE_ROWS = 24;

/** Shares traded at each price, from the lowest row up. */
export interface VolumeProfile {
  low: number;
  /** The height of one row, in dollars. */
  rowSize: number;
  /** Shares traded in each row, lowest price first. */
  volumes: number[];
  /** The row with the most shares traded (the "point of control"). */
  peakRow: number;
  /** The middle price of the busiest row. */
  peakPrice: number;
}

/**
 * Shares traded at each price over `candles`. A candle's volume is spread
 * evenly over the rows its high-to-low range touches, since the data doesn't
 * say where inside the candle each trade happened. Null with no volume (some
 * indexes report none) or no price range.
 */
export function volumeProfile(
  candles: Candle[],
  rows = PROFILE_ROWS,
): VolumeProfile | null {
  const traded = candles.filter((candle) => candle.volume > 0);
  if (traded.length === 0) return null;
  const low = Math.min(...traded.map((candle) => candle.low));
  const high = Math.max(...traded.map((candle) => candle.high));
  if (!(high > low)) return null;
  const rowSize = (high - low) / rows;
  const rowOf = (price: number) =>
    Math.min(rows - 1, Math.max(0, Math.floor((price - low) / rowSize)));
  const volumes = Array<number>(rows).fill(0);
  for (const candle of traded) {
    const first = rowOf(candle.low);
    const last = rowOf(candle.high);
    const share = candle.volume / (last - first + 1);
    for (let row = first; row <= last; row++) volumes[row] += share;
  }
  const peakRow = volumes.indexOf(Math.max(...volumes));
  return {
    low,
    rowSize,
    volumes,
    peakRow,
    peakPrice: low + (peakRow + 0.5) * rowSize,
  };
}

/** A candle drawn as Heikin-Ashi: the same time, smoothed prices. */
export type SmoothedCandle = Pick<
  Candle,
  "time" | "open" | "high" | "low" | "close"
>;

/**
 * The next Heikin-Ashi candle: its close is the average of the real candle's
 * four prices, and its open is halfway through the previous smoothed candle,
 * so each candle leans on the one before and trends show as long runs of one
 * color. The first candle opens halfway between its own open and close.
 */
export function nextHeikinAshi(
  previous: SmoothedCandle | undefined,
  candle: Candle,
): SmoothedCandle {
  const close = (candle.open + candle.high + candle.low + candle.close) / 4;
  const open = previous
    ? (previous.open + previous.close) / 2
    : (candle.open + candle.close) / 2;
  return {
    time: candle.time,
    open,
    high: Math.max(candle.high, open, close),
    low: Math.min(candle.low, open, close),
    close,
  };
}

/** Every candle as Heikin-Ashi, oldest first. */
export function heikinAshi(candles: Candle[]): SmoothedCandle[] {
  const smoothed: SmoothedCandle[] = [];
  for (const candle of candles) {
    smoothed.push(nextHeikinAshi(smoothed[smoothed.length - 1], candle));
  }
  return smoothed;
}
