import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { shortPatternName } from "./chartIndicators";
import { findPatterns, PATTERN_NAMES } from "./patterns";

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

  /** The last pattern found after a trend and the given candles. */
  function lastPattern(direction: 1 | -1, ...extra: number[][]) {
    const bars = [
      ...trend(direction),
      ...extra.map(([open, high, low, close], i) =>
        candle(10 + i, open, high, low, close),
      ),
    ];
    const found = findPatterns(bars);
    return found[found.length - 1];
  }

  it.each([
    // One candle: the same shape can mean opposite things after a rise or a drop.
    ["Inverted hammer", -1, [[110, 111.6, 109.95, 110.3]]],
    ["Hanging man", 1, [[130, 130.55, 128.5, 130.5]]],
    ["Bullish marubozu", 1, [[130.1, 132.15, 130.05, 132.1]]],
    ["Bearish marubozu", -1, [[109.9, 109.95, 107.85, 107.9]]],
    // Two candles.
    ["Bullish harami", -1, [[110.2, 110.5, 110.1, 110.45]]],
    ["Bearish harami", 1, [[129.8, 129.9, 129.5, 129.55]]],
    ["Piercing line", -1, [[109.8, 110.7, 109.7, 110.6]]],
    ["Dark cloud cover", 1, [[130.2, 130.3, 129.3, 129.4]]],
    // Three candles.
    [
      "Morning star",
      -1,
      [
        [110, 110.1, 108.4, 108.5],
        [108.4, 108.5, 108.1, 108.3],
        [108.4, 109.9, 108.3, 109.8],
      ],
    ],
    [
      "Evening star",
      1,
      [
        [130, 131.6, 129.9, 131.5],
        [131.6, 131.9, 131.5, 131.7],
        [131.6, 131.7, 130.2, 130.3],
      ],
    ],
    [
      "Three white soldiers",
      -1,
      [
        [110, 111.05, 109.95, 111],
        [110.5, 111.6, 110.45, 111.5],
        [111.2, 112.3, 111.15, 112.2],
      ],
    ],
    [
      "Three black crows",
      1,
      [
        [130, 130.05, 128.95, 129],
        [129.5, 129.55, 128.45, 128.5],
        [128.8, 128.85, 127.75, 127.8],
      ],
    ],
  ] as const)("spots %s", (name, direction, candles) => {
    const found = lastPattern(direction, ...candles.map((c) => [...c]));
    expect(found?.name).toBe(name);
    expect(found?.index).toBe(10 + candles.length - 1);
  });

  it("calls the same long-lower-wick candle a hammer after a drop and a hanging man after a rise", () => {
    const shape = [0, 0.55, -1.5, 0.5];
    const after = (direction: 1 | -1) => {
      const base = direction === 1 ? 130 : 110;
      return lastPattern(
        direction,
        shape.map((step) => base + step),
      )?.name;
    };
    expect(after(-1)).toBe("Hammer");
    expect(after(1)).toBe("Hanging man");
  });

  it("doesn't call three falling candles in a downtrend three black crows", () => {
    expect(
      findPatterns(trend(-1)).some((p) => p.name === "Three black crows"),
    ).toBe(false);
  });

  it("names 17 patterns", () => {
    expect(PATTERN_NAMES).toHaveLength(17);
  });
});

describe("pattern labels on the chart", () => {
  it("shortens names because the arrow color shows the direction", () => {
    expect(shortPatternName("Bullish engulfing")).toBe("Engulfing");
    expect(shortPatternName("Bearish harami")).toBe("Harami");
    expect(shortPatternName("Three white soldiers")).toBe("3 soldiers");
    expect(shortPatternName("Hammer")).toBe("Hammer");
  });
});
