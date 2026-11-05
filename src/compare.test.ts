import { describe, expect, it } from "vitest";
import {
  addComparison,
  COMPARE_COLORS,
  loadComparisons,
  MAX_COMPARE,
  percentMove,
} from "./compare";
import type { Candle } from "./marketApi";

const closes = (values: number[]): Candle[] =>
  values.map((close, time) => ({
    time,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
  }));

describe("compare stocks", () => {
  it("adds tickers in capitals and explains ones it can't add", () => {
    expect(addComparison([], " amd ", "SPY")).toEqual(["AMD"]);
    expect(addComparison([], "SPY", "SPY")).toBe(
      "SPY is already the main chart.",
    );
    expect(addComparison(["AMD"], "amd", "SPY")).toBe(
      "AMD is already being compared.",
    );
    expect(addComparison([], "not a ticker", "SPY")).toContain("ticker");
    expect(addComparison(["A", "B", "C"], "D", "SPY")).toContain("up to 3");
  });

  it("has a color for every slot", () => {
    expect(COMPARE_COLORS.length).toBeGreaterThanOrEqual(MAX_COMPARE);
  });

  it("measures the move from the first candle to the last", () => {
    expect(percentMove(closes([100, 90, 110]))).toBeCloseTo(0.1);
    expect(percentMove([])).toBeNull();
  });

  it("keeps a saved list, at most three, and ignores junk", () => {
    expect(
      loadComparisons({ getItem: () => '["AMD","QQQ","NVDA","TSLA",5]' }),
    ).toEqual(["AMD", "QQQ", "NVDA"]);
    expect(loadComparisons({ getItem: () => "{bad" })).toEqual([]);
  });
});
