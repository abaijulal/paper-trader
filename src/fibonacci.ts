/** Every Fibonacci ratio offered: the standard retracements plus two extensions. */
export const FIB_RATIOS = [
  0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618,
] as const;

/** The ones shown by default, as on TradingView. */
export const DEFAULT_FIB_RATIOS: number[] = [
  0, 0.236, 0.382, 0.5, 0.618, 0.786, 1,
];

export interface FibLevel {
  ratio: number;
  price: number;
}

/** A retracement the user drew, with their settings. Saved per symbol. */
export interface FibDrawing {
  /** Where the move started (100%). */
  start: number;
  /** Where the move ended (0%). */
  end: number;
  visible: boolean;
  ratios: number[];
}

export function newFibDrawing(start: number, end: number): FibDrawing {
  return { start, end, visible: true, ratios: [...DEFAULT_FIB_RATIOS] };
}

/**
 * Levels for a retracement drawn from `start` to `end` (for an uptrend, the swing low then the swing high).
 * 0% sits at `end` and 100% at `start`, so 61.8% is how far price may pull back from the move.
 */
export function fibonacciLevels(
  start: number,
  end: number,
  ratios: readonly number[] = DEFAULT_FIB_RATIOS,
): FibLevel[] {
  return [...ratios]
    .sort((a, b) => a - b)
    .map((ratio) => ({ ratio, price: end - ratio * (end - start) }));
}

/** Swaps start and end, so an uptrend retracement becomes a downtrend one. */
export function reverseFib(drawing: FibDrawing): FibDrawing {
  return { ...drawing, start: drawing.end, end: drawing.start };
}
