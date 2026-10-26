/** The standard Fibonacci retracement ratios, as on TradingView. */
export const FIB_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const;

export interface FibLevel {
  ratio: number;
  price: number;
}

/**
 * Levels for a retracement drawn from `start` to `end` (for an uptrend, the swing low then the swing high).
 * 0% sits at `end` and 100% at `start`, so 61.8% is how far price may pull back from the move.
 */
export function fibonacciLevels(start: number, end: number): FibLevel[] {
  return FIB_RATIOS.map((ratio) => ({
    ratio,
    price: end - ratio * (end - start),
  }));
}
