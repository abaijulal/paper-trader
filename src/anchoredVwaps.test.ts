import { describe, expect, it } from "vitest";
import {
  addAnchor,
  clearAnchors,
  loadAnchors,
  MAX_ANCHORS,
  saveAnchors,
} from "./anchoredVwaps";
import { anchoredVwap } from "./indicators";

const bar = (time: number, price: number, volume: number) => ({
  time,
  high: price,
  low: price,
  close: price,
  volume,
});

describe("anchoredVwap", () => {
  it("averages the price paid since the anchor, weighted by volume", () => {
    const bars = [
      bar(1, 90, 500),
      bar(2, 100, 100),
      bar(3, 110, 300),
      bar(4, 120, 100),
    ];
    expect(anchoredVwap(bars, 2)).toEqual([
      null,
      100,
      (100 * 100 + 110 * 300) / 400, // 107.5
      (100 * 100 + 110 * 300 + 120 * 100) / 500, // 110
    ]);
  });

  it("uses each candle's typical price (high, low, close)", () => {
    const candle = { time: 1, high: 12, low: 6, close: 9, volume: 10 };
    expect(anchoredVwap([candle], 1)).toEqual([9]);
  });

  it("keeps going across days, unlike the daily VWAP", () => {
    const day = 86_400;
    const bars = [bar(day, 100, 100), bar(2 * day, 200, 100)];
    expect(anchoredVwap(bars, day)[1]).toBe(150);
  });

  it("starts at the first candle at or after an anchor between candles", () => {
    expect(anchoredVwap([bar(10, 50, 1), bar(20, 60, 1)], 15)).toEqual([
      null,
      60,
    ]);
  });

  it("draws nothing when the anchor is before the chart's first candle", () => {
    expect(anchoredVwap([bar(10, 50, 1), bar(20, 60, 1)], 5)).toEqual([
      null,
      null,
    ]);
  });

  it("waits out candles with no volume", () => {
    expect(anchoredVwap([bar(1, 50, 0), bar(2, 60, 10)], 1)).toEqual([
      null,
      60,
    ]);
  });
});

describe("saved anchors", () => {
  function memory() {
    const items = new Map<string, string>();
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    };
  }

  it("keeps up to 3 per stock, replacing the oldest", () => {
    let anchors = {};
    for (const time of [1, 2, 3, 4]) anchors = addAnchor(anchors, "AAPL", time);
    expect(anchors).toEqual({ AAPL: [2, 3, 4] });
    expect(MAX_ANCHORS).toBe(3);
  });

  it("doesn't add the same candle twice", () => {
    const anchors = addAnchor(addAnchor({}, "AAPL", 5), "AAPL", 5);
    expect(anchors).toEqual({ AAPL: [5] });
  });

  it("clears one stock and leaves the others", () => {
    const anchors = addAnchor(addAnchor({}, "AAPL", 1), "NVDA", 2);
    expect(clearAnchors(anchors, "AAPL")).toEqual({ NVDA: [2] });
  });

  it("survives a reload and ignores damage", () => {
    const storage = memory();
    saveAnchors(storage, { AAPL: [1, 2] });
    expect(loadAnchors(storage)).toEqual({ AAPL: [1, 2] });
    storage.setItem("paper-avwap-v1", '{"AAPL":"x","NVDA":[1,"y",3]}');
    expect(loadAnchors(storage)).toEqual({ NVDA: [1, 3] });
    storage.setItem("paper-avwap-v1", "[]");
    expect(loadAnchors(storage)).toEqual({});
  });
});
