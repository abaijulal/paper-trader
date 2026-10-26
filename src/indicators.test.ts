import { describe, expect, it } from "vitest";
import {
  bollinger,
  ema,
  lastValue,
  macd,
  recentCross,
  rsi,
  sma,
  vwap,
} from "./indicators";

describe("moving averages", () => {
  it("averages the last few values", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("weights recent values more in an EMA", () => {
    const values = ema([1, 2, 3, 4, 10], 3);
    expect(values[2]).toBe(2);
    expect(values[4]).toBe(6.5);
  });
});

describe("RSI", () => {
  it("is 100 when price only rises and low when it only falls", () => {
    const rising = Array.from({ length: 20 }, (_, index) => 100 + index);
    const falling = Array.from({ length: 20 }, (_, index) => 100 - index);
    expect(lastValue(rsi(rising))).toBe(100);
    expect(lastValue(rsi(falling))).toBe(0);
  });

  it("matches a known value", () => {
    // Wilder's classic example data, whose 14-day RSI is about 70.5.
    const closes = [
      44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08,
      45.89, 46.03, 45.61, 46.28, 46.28,
    ];
    expect(lastValue(rsi(closes))).toBeCloseTo(70.5, 0);
  });
});

describe("MACD and crosses", () => {
  it("turns positive in a steady uptrend", () => {
    const closes = Array.from({ length: 60 }, (_, index) => 100 + index);
    const { macd: line, signal } = macd(closes);
    expect(lastValue(line)).toBeGreaterThan(0);
    expect(lastValue(signal)).not.toBeNull();
  });

  it("finds a recent cross and its direction", () => {
    expect(recentCross([1, 1, 3], [2, 2, 2], 3)).toEqual({
      direction: "above",
      barsAgo: 0,
    });
    expect(recentCross([3, 1, 1], [2, 2, 2], 3)).toEqual({
      direction: "below",
      barsAgo: 1,
    });
    expect(recentCross([1, 1, 1], [2, 2, 2], 2)).toBeNull();
  });
});

describe("Bollinger Bands and VWAP", () => {
  it("has no width when price doesn't move, and widens when it does", () => {
    const calm = bollinger(Array.from({ length: 20 }, () => 50));
    expect(lastValue(calm.upper)).toBe(50);
    const choppy = bollinger(
      Array.from({ length: 20 }, (_, index) => (index % 2 ? 48 : 52)),
    );
    expect(lastValue(choppy.upper)).toBe(54);
    expect(lastValue(choppy.lower)).toBe(46);
  });

  it("weights each bar's price by its volume and restarts each day", () => {
    const day = 86400;
    const values = vwap([
      { time: 0, high: 10, low: 10, close: 10, volume: 100 },
      { time: 60, high: 20, low: 20, close: 20, volume: 300 },
      { time: day, high: 30, low: 30, close: 30, volume: 50 },
    ]);
    expect(values).toEqual([10, 17.5, 30]);
  });
});
