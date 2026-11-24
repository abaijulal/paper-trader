import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { heikinAshi, nextHeikinAshi, volumeProfile } from "./volumeProfile";

const candle = (
  time: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume = 100,
): Candle => ({ time, open, high, low, close, volume });

describe("volumeProfile", () => {
  it("spreads each candle's volume over the rows its range touches", () => {
    // Range 100–110 in 10 rows of $1.
    const profile = volumeProfile(
      [
        candle(1, 100, 101, 100, 100.5, 300), // rows 0–1
        candle(2, 105, 105.5, 105, 105.2, 50), // row 5 only
        candle(3, 109, 110, 109, 109.5, 200), // rows 9 (top clamps into 9)
      ],
      10,
    )!;
    expect(profile.low).toBe(100);
    expect(profile.rowSize).toBeCloseTo(1);
    expect(profile.volumes).toEqual([150, 150, 0, 0, 0, 50, 0, 0, 0, 200]);
  });

  it("keeps the total volume", () => {
    const candles = [
      candle(1, 10, 14, 9, 13, 1000),
      candle(2, 13, 15, 12, 12, 2500),
      candle(3, 12, 13, 10, 11, 700),
    ];
    const total = volumeProfile(candles)!.volumes.reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(4200);
  });

  it("finds the busiest price", () => {
    const profile = volumeProfile(
      [
        candle(1, 100, 101, 100, 100.5, 100),
        candle(2, 104, 104.5, 104, 104.2, 900),
        candle(3, 109, 110, 109, 109.5, 100),
      ],
      10,
    )!;
    expect(profile.peakRow).toBe(4);
    expect(profile.peakPrice).toBeCloseTo(104.5);
  });

  it("is null without volume or without a price range", () => {
    expect(volumeProfile([])).toBe(null);
    expect(volumeProfile([candle(1, 100, 101, 99, 100, 0)])).toBe(null);
    expect(volumeProfile([candle(1, 100, 100, 100, 100, 50)])).toBe(null);
  });
});

describe("heikinAshi", () => {
  it("closes at the average of the four prices and opens halfway through the last one", () => {
    const [first, second] = heikinAshi([
      candle(1, 10, 14, 8, 12),
      candle(2, 12, 16, 11, 15),
    ]);
    expect(first).toEqual({ time: 1, open: 11, high: 14, low: 8, close: 11 });
    expect(second.open).toBe(11); // (11 + 11) / 2
    expect(second.close).toBe(13.5); // (12 + 16 + 11 + 15) / 4
    expect(second.high).toBe(16);
    expect(second.low).toBe(11);
  });

  it("stretches the high and low to cover the smoothed open and close", () => {
    // A gap up: the smoothed open sits below this candle's own low.
    const [, gap] = heikinAshi([
      candle(1, 10, 10.5, 9.5, 10),
      candle(2, 20, 21, 19, 20),
    ]);
    expect(gap.open).toBe(10);
    expect(gap.low).toBe(10);
    expect(gap.high).toBe(21);
    // A gap down: the smoothed open sits above this candle's own high.
    const [, drop] = heikinAshi([
      candle(1, 20, 21, 19, 20),
      candle(2, 10, 10.5, 9.5, 10),
    ]);
    expect(drop.open).toBe(20);
    expect(drop.high).toBe(20);
    expect(drop.low).toBe(9.5);
  });

  it("turns a choppy uptrend into a run of rising candles", () => {
    const choppy = [
      candle(1, 100, 102, 99, 101),
      candle(2, 101, 104, 100, 103),
      candle(3, 103, 104, 101, 102), // a red day in the middle
      candle(4, 102, 106, 102, 105),
      candle(5, 105, 108, 104, 107),
    ];
    const smoothed = heikinAshi(choppy);
    expect(choppy[2].close < choppy[2].open).toBe(true);
    expect(smoothed.every((c) => c.close >= c.open)).toBe(true);
  });

  it("matches one step at a time", () => {
    const candles = [candle(1, 5, 6, 4, 5.5), candle(2, 5.5, 7, 5, 6.5)];
    const [first, second] = heikinAshi(candles);
    expect(nextHeikinAshi(first, candles[1])).toEqual(second);
  });
});
