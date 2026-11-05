import { describe, expect, it } from "vitest";
import {
  SCREEN_FILTERS,
  SCREENER_STOCKS,
  screen,
  sortStocks,
  toggleFilter,
} from "./screener";
import type { Snapshot } from "./signals";

function stock(symbol: string, extra: Partial<Snapshot>): Snapshot {
  return {
    symbol,
    price: 100,
    change: 0,
    rsi: 50,
    versus50: 0.01,
    versus200: 0.05,
    macdRising: true,
    fromHigh: -0.1,
    fromLow: 0.2,
    volumeRatio: 1,
    ...extra,
  };
}

const stocks = [
  stock("DIP", { rsi: 25, versus200: 0.1, change: -0.03 }),
  stock("HOT", { rsi: 78, fromHigh: -0.01, volumeRatio: 2.5, change: 0.04 }),
  stock("SLUMP", { rsi: 28, versus200: -0.15, fromLow: 0.02 }),
  stock("NEW", { rsi: null, versus200: null }),
];

describe("stock screener", () => {
  it("checks about 40 different popular stocks", () => {
    expect(SCREENER_STOCKS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(SCREENER_STOCKS).size).toBe(SCREENER_STOCKS.length);
  });

  it("keeps stocks that pass every chosen filter", () => {
    const names = (chosen: string[]) =>
      screen(stocks, chosen).map((item) => item.symbol);
    expect(names([])).toEqual(["DIP", "HOT", "SLUMP", "NEW"]);
    expect(names(["rsi-low"])).toEqual(["DIP", "SLUMP"]);
    // Oversold but still in a long-term uptrend: a classic dip to buy.
    expect(names(["rsi-low", "above-200"])).toEqual(["DIP"]);
    expect(names(["volume", "near-high", "up"])).toEqual(["HOT"]);
    expect(names(["near-low"])).toEqual(["SLUMP"]);
  });

  it("never matches a stock with missing data on that filter", () => {
    expect(screen([stocks[3]], ["rsi-low"])).toEqual([]);
    expect(screen([stocks[3]], ["above-200"])).toEqual([]);
  });

  it("unticks the opposite filter when ticking one", () => {
    expect(toggleFilter(["rsi-low", "volume"], "rsi-high")).toEqual([
      "volume",
      "rsi-high",
    ]);
    expect(toggleFilter(["rsi-low"], "rsi-low")).toEqual([]);
    for (const filter of SCREEN_FILTERS) {
      if (!filter.opposite) continue;
      const other = SCREEN_FILTERS.find((item) => item.id === filter.opposite);
      expect(other?.opposite, filter.id).toBe(filter.id);
    }
  });

  it("sorts by a column, with missing numbers last", () => {
    const byRsi = sortStocks(stocks, "rsi", false).map((item) => item.symbol);
    expect(byRsi).toEqual(["DIP", "SLUMP", "HOT", "NEW"]);
    expect(sortStocks(stocks, "rsi", true)[0].symbol).toBe("HOT");
    expect(sortStocks(stocks, "symbol", false)[0].symbol).toBe("DIP");
  });
});
