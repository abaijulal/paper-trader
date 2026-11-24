import type { ClosedTrade } from "./tradeStats";

/** Fewer closed trades than this say too little to simulate. */
export const MIN_TRADES = 10;
export const RUNS = 1000;
export const TRADE_CHOICES = [50, 100, 250] as const;

/** Where the runs stood after a number of trades: the worst 10%, the middle, the best 10%. */
export interface Band {
  low: number;
  middle: number;
  high: number;
}

export interface Simulation {
  start: number;
  /** One band per step, from 0 trades (the start) to the last. */
  bands: Band[];
  /** A few whole runs, to draw as thin lines. */
  samples: number[][];
  /** Share of runs that end above where they started. */
  chanceUp: number;
  /** Share of runs that fall to half the start or less at any point. */
  chanceHalfGone: number;
}

/** A repeatable random number source for tests (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The stock trades (bought or shorted) the simulation draws from, with their profit or loss. */
export function stockResults(closed: ClosedTrade[]): number[] {
  return closed
    .filter((trade) => trade.kind === "stock" || trade.kind === "short")
    .map((trade) => trade.pnl);
}

/** The value at fraction `share` (0 to 1) through sorted `values`. */
function percentile(sorted: number[], share: number): number {
  const position = (sorted.length - 1) * share;
  const below = Math.floor(position);
  const above = Math.ceil(position);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}

/**
 * Plays out `trades` future trades `runs` times, each trade picked at random
 * from your real results (so a typical win, a typical loss, and how often
 * each happens all come from what you've actually done). A run that hits
 * $0 stops there. Null with fewer than MIN_TRADES results.
 */
export function simulate(
  results: number[],
  start: number,
  trades: number,
  runs = RUNS,
  random: () => number = Math.random,
  sampleCount = 25,
): Simulation | null {
  if (results.length < MIN_TRADES || !(start > 0)) return null;
  const paths: number[][] = [];
  let up = 0;
  let halfGone = 0;
  for (let run = 0; run < runs; run++) {
    const path = [start];
    let value = start;
    let fellToHalf = false;
    for (let step = 0; step < trades; step++) {
      if (value > 0) {
        value += results[Math.floor(random() * results.length)];
        value = Math.max(0, value);
      }
      if (value <= start / 2) fellToHalf = true;
      path.push(value);
    }
    if (value > start) up++;
    if (fellToHalf) halfGone++;
    paths.push(path);
  }
  const bands: Band[] = [];
  for (let step = 0; step <= trades; step++) {
    const sorted = paths.map((path) => path[step]).sort((a, b) => a - b);
    bands.push({
      low: percentile(sorted, 0.1),
      middle: percentile(sorted, 0.5),
      high: percentile(sorted, 0.9),
    });
  }
  return {
    start,
    bands,
    samples: paths.slice(0, sampleCount),
    chanceUp: up / runs,
    chanceHalfGone: halfGone / runs,
  };
}

/** The average profit or loss per trade: what each trade is worth to you, on average. */
export function expectancy(results: number[]): number {
  return results.length === 0
    ? 0
    : results.reduce((sum, result) => sum + result, 0) / results.length;
}
