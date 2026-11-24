import type { Candle } from "./marketApi";

/**
 * Folds a fresh poll into the candles on screen. Yahoo sends the candle still
 * in progress as a flat placeholder (open = high = low = close = the latest
 * price, volume 0), and only sends that minute's real values once the next
 * one starts. So:
 *
 * - a placeholder for the newest candle grows it like a live candle: its
 *   open stays, its high and low stretch to the new price, its close moves;
 * - a candle that came back with different values (a finished minute's real
 *   ones) replaces the old one, however far back;
 * - newer candles are added.
 *
 * Returns the merged candles and the index of the first one that changed
 * (null when nothing did), so the chart redraws only what it must.
 */
export function mergeCandles(
  history: Candle[],
  incoming: Candle[],
): { candles: Candle[]; firstChanged: number | null } {
  const candles = [...history];
  const indexOf = new Map(candles.map((candle, index) => [candle.time, index]));
  let firstChanged: number | null = null;
  const mark = (index: number) => {
    firstChanged =
      firstChanged === null ? index : Math.min(firstChanged, index);
  };
  for (const candle of [...incoming].sort((a, b) => a.time - b.time)) {
    const index = indexOf.get(candle.time);
    if (index === undefined) {
      const last = candles[candles.length - 1];
      if (last && candle.time < last.time) continue;
      candles.push(candle);
      indexOf.set(candle.time, candles.length - 1);
      mark(candles.length - 1);
      continue;
    }
    const old = candles[index];
    const placeholder =
      candle.volume === 0 &&
      candle.open === candle.close &&
      candle.high === candle.close &&
      candle.low === candle.close;
    const next =
      placeholder && index === candles.length - 1
        ? {
            ...old,
            high: Math.max(old.high, candle.close),
            low: Math.min(old.low, candle.close),
            close: candle.close,
          }
        : candle;
    if (
      next.open !== old.open ||
      next.high !== old.high ||
      next.low !== old.low ||
      next.close !== old.close ||
      next.volume !== old.volume
    ) {
      candles[index] = next;
      mark(index);
    }
  }
  return { candles, firstChanged };
}
