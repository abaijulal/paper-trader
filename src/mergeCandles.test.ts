import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { mergeCandles } from "./mergeCandles";

const bar = (
  time: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume = 1000,
): Candle => ({ time, open, high, low, close, volume });
/** Yahoo's stand-in for the minute in progress: one price, no volume. */
const placeholder = (time: number, price: number) =>
  bar(time, price, price, price, price, 0);

describe("mergeCandles", () => {
  const history = [bar(60, 10, 11, 9, 10.5), placeholder(120, 10.6)];

  it("fixes a finished minute that was showing as a flat dash (the bug)", () => {
    // Next poll: 2:00's real values arrive, and 3:00 starts as a placeholder.
    const { candles, firstChanged } = mergeCandles(history, [
      bar(60, 10, 11, 9, 10.5),
      bar(120, 10.5, 10.9, 10.2, 10.8, 800),
      placeholder(180, 10.8),
    ]);
    expect(candles[1]).toEqual(bar(120, 10.5, 10.9, 10.2, 10.8, 800));
    expect(candles).toHaveLength(3);
    expect(firstChanged).toBe(1);
  });

  it("grows the live candle from each poll's price instead of a dash", () => {
    let candles = history;
    for (const price of [10.9, 10.3, 10.7]) {
      candles = mergeCandles(candles, [placeholder(120, price)]).candles;
    }
    expect(candles[1]).toEqual(bar(120, 10.6, 10.9, 10.3, 10.7, 0));
  });

  it("only grows the newest candle from a placeholder", () => {
    const { candles, firstChanged } = mergeCandles(
      [bar(60, 10, 11, 9, 10.5), bar(120, 10.5, 10.9, 10.2, 10.8)],
      [placeholder(60, 12)],
    );
    // An older candle sent as a placeholder replaces it as sent.
    expect(candles[0]).toEqual(placeholder(60, 12));
    expect(firstChanged).toBe(0);
  });

  it("adds newer candles and ignores ones older than the newest", () => {
    const { candles, firstChanged } = mergeCandles(history, [
      bar(30, 1, 1, 1, 1),
      bar(240, 11, 12, 10, 11.5),
    ]);
    expect(candles.map((c) => c.time)).toEqual([60, 120, 240]);
    expect(firstChanged).toBe(2);
  });

  it("reports no change when the poll matches what's shown", () => {
    const same = mergeCandles(history, history);
    expect(same.firstChanged).toBe(null);
    expect(same.candles).toEqual(history);
  });

  it("doesn't change the candles it was given", () => {
    const before = JSON.stringify(history);
    mergeCandles(history, [bar(120, 1, 2, 0.5, 1.5)]);
    expect(JSON.stringify(history)).toBe(before);
  });
});
