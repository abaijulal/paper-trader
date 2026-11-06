import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import {
  bestAndWorst,
  monthlyMoves,
  monthStats,
  weekdayStats,
} from "./seasonality";

/** One candle per given date, closing at the given price. */
const on = (days: [string, number][]): Candle[] =>
  days.map(([date, close]) => ({
    time: Date.parse(`${date}T00:00:00Z`) / 1000,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
  }));

describe("seasonality", () => {
  const candles = on([
    ["2024-11-29", 100],
    ["2024-12-31", 110], // December 2024: +10%
    ["2025-01-31", 99], // January 2025: −10%
    ["2025-11-28", 100],
    ["2025-12-31", 105], // December 2025: +5%
    ["2026-01-15", 120], // January 2026 isn't finished yet
  ]);

  it("measures each month from the last close of the month before", () => {
    const moves = monthlyMoves(candles, "2026-01-20");
    expect(moves.map((item) => item.month)).toEqual([
      "2024-12",
      "2025-01",
      "2025-11",
      "2025-12",
    ]);
    expect(moves[0].move).toBeCloseTo(0.1);
    expect(moves[1].move).toBeCloseTo(-0.1);
  });

  it("averages each calendar month across years and counts the up years", () => {
    const stats = monthStats(candles, "2026-01-20");
    const december = stats[11];
    expect(december.average).toBeCloseTo(0.075);
    expect(december).toMatchObject({ label: "Dec", up: 2, count: 2 });
    // The unfinished January 2026 isn't counted.
    expect(stats[0]).toMatchObject({ up: 0, count: 1 });
    expect(stats[5].average).toBeNull(); // no June data
  });

  it("finds the best and worst months", () => {
    const result = bestAndWorst(monthStats(candles, "2026-01-20"));
    expect(result?.best.label).toBe("Dec");
    expect(result?.worst.label).toBe("Jan");
    expect(bestAndWorst([])).toBeNull();
  });

  it("averages each weekday's daily move", () => {
    // Mon Nov 2 2026 through Fri Nov 6, then Mon Nov 9.
    const week = on([
      ["2026-10-30", 100], // a Friday, the starting point
      ["2026-11-02", 102], // Mon +2%
      ["2026-11-03", 102], // Tue 0%
      ["2026-11-04", 101.98], // Wed slightly down
      ["2026-11-05", 103], // Thu up
      ["2026-11-06", 103], // Fri 0%
      ["2026-11-09", 105.06], // Mon +2%
    ]);
    const stats = weekdayStats(week);
    expect(stats.map((item) => item.label)).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
    ]);
    expect(stats[0]).toMatchObject({ up: 2, count: 2 });
    expect(stats[0].average).toBeCloseTo(0.02);
    expect(stats[2]).toMatchObject({ up: 0, count: 1 });
    // The Friday before the first Monday is only a starting point; 0% isn't "up".
    expect(stats[4]).toMatchObject({ up: 0, count: 1 });
  });
});
