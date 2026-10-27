import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { findPatterns } from "./patterns";

const candle = (
  time: number,
  open: number,
  high: number,
  low: number,
  close: number,
): Candle => ({ time, open, high, low, close, volume: 1000 });

/** Ten one-dollar candles stepping down (or up) from 120, to set a trend. */
function trend(direction: 1 | -1): Candle[] {
  return Array.from({ length: 10 }, (_, index) => {
    const open = 120 + direction * index;
    const close = open + direction;
    return candle(
      index,
      open,
      Math.max(open, close) + 0.2,
      Math.min(open, close) - 0.2,
      close,
    );
  });
}

describe("candle patterns", () => {
  it("finds nothing in a plain steady trend", () => {
    expect(findPatterns(trend(-1))).toEqual([]);
  });

  it("spots a hammer after a downtrend", () => {
    const bars = [...trend(-1), candle(10, 110, 110.6, 108.5, 110.5)];
    expect(findPatterns(bars)).toEqual([
      { index: 10, name: "Hammer", bias: "bullish" },
    ]);
  });

  it("spots a shooting star after an uptrend", () => {
    const bars = [...trend(1), candle(10, 130.5, 132, 129.9, 130)];
    expect(findPatterns(bars)).toEqual([
      { index: 10, name: "Shooting star", bias: "bearish" },
    ]);
  });

  it("spots a bullish engulfing candle that swallows the last red one", () => {
    const bars = [...trend(-1), candle(10, 109.9, 111.5, 109.7, 111.3)];
    expect(findPatterns(bars)).toEqual([
      { index: 10, name: "Bullish engulfing", bias: "bullish" },
    ]);
  });

  it("calls a candle that closes where it opened a doji", () => {
    const bars = [...trend(1), candle(10, 130, 131, 129, 130.05)];
    expect(findPatterns(bars)).toEqual([
      { index: 10, name: "Doji", bias: "neutral" },
    ]);
  });

  it("ignores candles too small to read", () => {
    const bars = [...trend(-1), candle(10, 110.02, 110.03, 110, 110.03)];
    expect(findPatterns(bars)).toEqual([]);
  });
});
