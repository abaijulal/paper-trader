import { describe, expect, it } from "vitest";
import {
  expectancy,
  MIN_TRADES,
  seededRandom,
  simulate,
  stockResults,
} from "./monteCarlo";
import type { ClosedTrade } from "./tradeStats";

const random = () => seededRandom(42);

describe("simulate", () => {
  it("needs at least 10 results", () => {
    expect(simulate(Array(MIN_TRADES - 1).fill(100), 1000, 10)).toBe(null);
    expect(simulate(Array(MIN_TRADES).fill(100), 1000, 10)).not.toBe(null);
  });

  it("adds up exactly when every trade is the same", () => {
    const result = simulate(Array(10).fill(50), 1000, 20, 100, random())!;
    expect(result.bands).toHaveLength(21);
    expect(result.bands[0]).toEqual({ low: 1000, middle: 1000, high: 1000 });
    expect(result.bands[20]).toEqual({ low: 2000, middle: 2000, high: 2000 });
    expect(result.chanceUp).toBe(1);
    expect(result.chanceHalfGone).toBe(0);
  });

  it("stops a run at $0 instead of going below", () => {
    const result = simulate(Array(10).fill(-300), 1000, 10, 50, random())!;
    expect(result.bands[10].high).toBe(0);
    expect(result.samples[0].slice(0, 6)).toEqual([1000, 700, 400, 100, 0, 0]);
    expect(result.chanceHalfGone).toBe(1);
    expect(result.chanceUp).toBe(0);
  });

  it("lands near the average result times the number of trades", () => {
    // Win $200 half the time, lose $100 half the time: +$50 a trade on average.
    const results = [...Array(5).fill(200), ...Array(5).fill(-100)];
    const result = simulate(results, 10_000, 100, 2000, random())!;
    expect(result.bands[100].middle).toBeGreaterThan(14_000);
    expect(result.bands[100].middle).toBeLessThan(16_000);
    // About 150 * sqrt(100) = $1,500 of spread either way, so the 10% edges sit near ±1.28 of it.
    expect(result.bands[100].low).toBeGreaterThan(12_000);
    expect(result.bands[100].high).toBeLessThan(18_000);
    expect(result.bands[100].low).toBeLessThan(result.bands[100].middle);
    expect(result.chanceUp).toBeGreaterThan(0.95);
  });

  it("counts a run that dips to half and recovers as having lost half", () => {
    // One huge loss is rare but possible; with many runs some hit it early.
    const results = [...Array(9).fill(100), -600];
    const result = simulate(results, 1000, 30, 1000, random())!;
    expect(result.chanceHalfGone).toBeGreaterThan(0);
    expect(result.chanceHalfGone).toBeLessThan(0.5);
  });

  it("puts the band's edges at the worst and best 10% of runs", () => {
    // One trade of -495, -485 … +495, evenly spread: the 10% edges sit near
    // -400 and +400 (the 25% edges would be near ±250).
    const results = Array.from({ length: 100 }, (_, i) => -495 + i * 10);
    const result = simulate(results, 10_000, 1, 5000, random())!;
    expect(result.bands[1].low - 10_000).toBeGreaterThan(-430);
    expect(result.bands[1].low - 10_000).toBeLessThan(-370);
    expect(result.bands[1].high - 10_000).toBeGreaterThan(370);
    expect(result.bands[1].high - 10_000).toBeLessThan(430);
  });

  it("doesn't count breaking even as ending up", () => {
    const result = simulate(Array(10).fill(0), 1000, 5, 100, random())!;
    expect(result.chanceUp).toBe(0);
  });

  it("gives the same answer for the same seed", () => {
    const results = [...Array(6).fill(120), ...Array(6).fill(-90)];
    const a = simulate(results, 5000, 50, 200, seededRandom(7))!;
    const b = simulate(results, 5000, 50, 200, seededRandom(7))!;
    expect(a).toEqual(b);
  });

  it("keeps a few whole runs to draw", () => {
    const result = simulate(Array(10).fill(10), 100, 5, 100, random(), 3)!;
    expect(result.samples).toHaveLength(3);
    expect(result.samples[0]).toHaveLength(6);
  });
});

describe("stockResults and expectancy", () => {
  const trade = (kind: ClosedTrade["kind"], pnl: number) =>
    ({ kind, pnl }) as ClosedTrade;

  it("uses stock trades and shorts, not options", () => {
    expect(
      stockResults([
        trade("stock", 50),
        trade("short", -20),
        trade("call", 300),
        trade("short put", 40),
      ]),
    ).toEqual([50, -20]);
  });

  it("averages what each trade made", () => {
    expect(expectancy([100, -50, 25])).toBeCloseTo(25);
    expect(expectancy([])).toBe(0);
  });
});
