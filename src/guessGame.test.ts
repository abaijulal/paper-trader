import { describe, expect, it } from "vitest";
import {
  AHEAD,
  judge,
  loadStats,
  NEW_STATS,
  pickDay,
  recordGuess,
  SHOWN,
} from "./guessGame";
import type { Candle } from "./marketApi";

const candles = (closes: number[]): Candle[] =>
  closes.map((close, index) => ({
    time: index * 86_400,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
  }));

describe("guess the next candle", () => {
  it("picks a day with 60 candles before it and 5 after", () => {
    expect(pickDay(100, () => 0)).toBe(SHOWN - 1);
    expect(pickDay(100, () => 0.9999)).toBe(100 - 1 - AHEAD);
    expect(() => pickDay(50)).toThrow();
  });

  it("checks the guess against the close 5 days later", () => {
    const rising = candles([100, 101, 102, 103, 104, 110]);
    const result = judge(rising, 0, "up");
    expect(result.change).toBeCloseTo(0.1, 10);
    expect(result.correct).toBe(true);
    expect(judge(rising, 0, "down").correct).toBe(false);
    const flat = candles([100, 100, 100, 100, 100, 100]);
    expect(judge(flat, 0, "up").correct).toBe(false);
    expect(judge(flat, 0, "down").correct).toBe(false);
  });

  it("keeps score, streak, and best streak", () => {
    let stats = NEW_STATS;
    for (const right of [true, true, false, true]) {
      stats = recordGuess(stats, right);
    }
    expect(stats).toEqual({ played: 4, correct: 3, streak: 1, bestStreak: 2 });
  });

  it("starts fresh if saved stats are broken", () => {
    expect(loadStats({ getItem: () => "{oops" })).toEqual(NEW_STATS);
  });
});
