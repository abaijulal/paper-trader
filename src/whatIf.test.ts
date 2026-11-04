import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { takeaway, toNewYorkClock, whatIfs } from "./whatIf";

/** 10:00 AM New York on Mon Nov 3 2025 (real time: 15:00 UTC), in seconds. */
const REAL_TEN_AM = Date.UTC(2025, 10, 3, 15, 0) / 1000;
/** The same moment as the server labels candles: New York clock written as UTC. */
const TEN_AM = Date.UTC(2025, 10, 3, 10, 0) / 1000;

/** One-minute candles from 10:00 with the given closes (high/low ±0.5). */
function minuteCandles(closes: number[]): Candle[] {
  return closes.map((close, index) => ({
    time: TEN_AM + index * 60,
    open: close,
    high: close + 0.5,
    low: close - 0.5,
    close,
    volume: 100,
  }));
}

// Price climbs 1 dollar a minute for 2 hours after 10:00.
const climbing = minuteCandles(Array.from({ length: 121 }, (_, i) => 100 + i));

const sold = {
  long: true,
  quantity: 10,
  entryPrice: 100,
  exitPrice: 105,
  closedAt: REAL_TEN_AM + 5 * 60,
};

describe("what if review", () => {
  it("lines up real trade times with the server's New York candle times", () => {
    // The bug this caught: a 10:05 sale was compared with 5:05 candles.
    expect(toNewYorkClock(REAL_TEN_AM)).toBe(TEN_AM);
    // In summer New York is UTC-4, not UTC-5.
    expect(toNewYorkClock(Date.UTC(2025, 6, 1, 14, 0) / 1000)).toBe(
      Date.UTC(2025, 6, 1, 10, 0) / 1000,
    );
  });

  it("shows what holding longer would have made", () => {
    const results = whatIfs(sold, climbing);
    const held30 = results.find(
      (item) => item.label === "Held 30 minutes longer",
    );
    // At 10:35 the close is 135: (135 - 100) × 10 = 350, vs 50 actually made.
    expect(held30).toMatchObject({ pnl: 350, difference: 300 });
    expect(
      results.find((item) => item.label === "Held 1 hour longer")?.pnl,
    ).toBe(650);
    expect(
      results.find(
        (item) => item.label === "Sold at the best price later that day",
      )?.pnl,
    ).toBe(1205);
  });

  it("uses the target and stop the trade had", () => {
    const results = whatIfs(
      { ...sold, takeProfit: 110, stopLoss: 90 },
      climbing,
    );
    expect(
      results.find(
        (item) => item.label === "Waited for your take-profit target",
      ),
    ).toMatchObject({ pnl: 100, time: TEN_AM + 10 * 60 });
    // Price never fell to the stop, so there's no stop line.
    expect(results.some((item) => item.label.includes("stop loss"))).toBe(
      false,
    );
  });

  it("flips the math for a short", () => {
    const results = whatIfs({ ...sold, long: false, exitPrice: 95 }, climbing);
    // A short loses as price climbs: holding to the close would have cost more.
    const dayEnd = results.find(
      (item) => item.label === "Held to the end of the day",
    );
    expect(dayEnd?.difference).toBeLessThan(0);
    expect(takeaway(results, 50)).toContain("saved money");
  });

  it("says when there's nothing after the sale to compare", () => {
    const results = whatIfs(
      { ...sold, closedAt: REAL_TEN_AM + 200 * 60 },
      climbing,
    );
    expect(results).toEqual([]);
    expect(takeaway(results, 50)).toContain("nothing after it");
  });

  it("suggests letting winners run when price kept going", () => {
    expect(takeaway(whatIfs(sold, climbing), 50)).toContain("let winners run");
  });
});
