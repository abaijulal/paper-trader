import { describe, expect, it } from "vitest";
import { readTrend, trendVerdict } from "./trend";

/** `count` closes moving by `step` each candle, with a small zigzag so it isn't a perfect line. */
const series = (count: number, start: number, step: number) =>
  Array.from(
    { length: count },
    (_, i) => start + i * step + (i % 2 ? 0.3 : -0.3),
  );

describe("readTrend", () => {
  it("calls a steady climb up", () => {
    const reading = readTrend(series(80, 100, 0.5))!;
    expect(reading.direction).toBe("up");
    expect(reading.price).toBeGreaterThan(reading.fast);
    expect(reading.fast).toBeGreaterThan(reading.slow);
    expect(reading.reason).toMatch(/^Price \$139\.\d\d is above its rising/);
  });

  it("calls a steady slide down", () => {
    expect(readTrend(series(80, 200, -0.5))!.direction).toBe("down");
  });

  it("calls a flat zigzag sideways", () => {
    const reading = readTrend(series(80, 100, 0))!;
    expect(reading.direction).toBe("sideways");
    expect(reading.reason).toMatch(/^No clear trend/);
  });

  it("calls a fresh drop after a long climb sideways, not up", () => {
    // Up for 70 candles, then a sharp fall puts price under the 20-candle average.
    const closes = [...series(70, 100, 0.5), 125, 122, 119, 116, 113];
    expect(readTrend(closes)!.direction).toBe("sideways");
  });

  it("calls a sharp bounce inside a downtrend sideways, not up", () => {
    // A long slide, then a quick rally: price is above a rising 20-candle
    // average, but that average is still below the 50.
    const closes = [...series(80, 200, -0.5), 162, 166, 170, 174, 178, 182];
    const reading = readTrend(closes)!;
    expect(reading.price).toBeGreaterThan(reading.fast);
    expect(reading.fast).toBeLessThan(reading.slow);
    expect(reading.direction).toBe("sideways");
  });

  it("needs 55 candles", () => {
    expect(readTrend(series(54, 100, 1))).toBe(null);
    expect(readTrend(series(55, 100, 1))).not.toBe(null);
  });
});

describe("trendVerdict", () => {
  const up = readTrend(series(80, 100, 0.5));
  const down = readTrend(series(80, 200, -0.5));

  it("says when every candle size agrees", () => {
    expect(trendVerdict([up, up, up])).toBe("All up");
    expect(trendVerdict([down, down, down])).toBe("All down");
  });

  it("says Mixed when they disagree", () => {
    expect(trendVerdict([up, down, up])).toBe("Mixed");
  });

  it("waits for every reading", () => {
    expect(trendVerdict([up, null, up])).toBe(null);
    expect(trendVerdict([])).toBe(null);
  });
});
