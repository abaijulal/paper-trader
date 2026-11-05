import { describe, expect, it } from "vitest";
import { CHEAT_SHEET } from "./candleCheatSheet";
import type { Candle } from "./marketApi";
import { findPatterns, PATTERN_NAMES } from "./patterns";

/** Ten small candles trending up or down, then the cheat sheet's shapes shifted to `base`. */
function chartEndingWith(
  shapes: { open: number; high: number; low: number; close: number }[],
  trend: "up" | "down",
): Candle[] {
  const start = trend === "down" ? 300 : 100;
  const step = trend === "down" ? -5 : 5;
  const leadIn = Array.from({ length: 10 }, (_, i) => {
    const close = start + i * step;
    return { open: close - step, high: close + 4, low: close - 4, close };
  });
  const base = trend === "down" ? 200 : 150;
  const shifted = shapes.map((shape) => ({
    open: shape.open + base,
    high: shape.high + base,
    low: shape.low + base,
    close: shape.close + base,
  }));
  return [...leadIn, ...shifted].map((bar, index) => ({
    time: index * 86_400,
    volume: 1,
    ...bar,
  }));
}

const entries = CHEAT_SHEET.flatMap((section) => section.entries);
/** Every pattern the chart's Candle patterns indicator labels. */
const detected = [...PATTERN_NAMES];

describe("candle cheat sheet", () => {
  it.each(detected)(
    "draws a %s the chart's pattern finder also recognizes",
    (name) => {
      const entry = entries.find((item) => item.name === name);
      expect(entry, name).toBeDefined();
      // Reversal patterns come after the move they reverse; marubozu follows its own way.
      const trend = entry!.after
        ? entry!.after === "rise"
          ? "up"
          : "down"
        : entry!.lean === "bullish"
          ? "up"
          : "down";
      const found = findPatterns(chartEndingWith(entry!.candles, trend));
      expect(found[found.length - 1]?.name).toBe(name);
    },
  );

  it("colors each example the way it reads", () => {
    for (const entry of entries) {
      const last = entry.candles[entry.candles.length - 1];
      if (entry.lean === "bullish")
        expect(last.close, entry.name).toBeGreaterThan(last.open);
      if (entry.lean === "bearish")
        expect(last.close, entry.name).toBeLessThan(last.open);
    }
  });
});
