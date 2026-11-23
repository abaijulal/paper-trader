import { describe, expect, it } from "vitest";
import {
  heatColor,
  mapSummary,
  marketMap,
  smallestCap,
  tileWeight,
} from "./marketMap";
import { MAP_STOCKS } from "./sectors";

const moves: Record<string, number> = {
  AAPL: 0.01,
  NVDA: 0.03,
  XOM: -0.02,
  CVX: -0.01,
  JPM: 0.005,
};
const moveOf = (symbol: string) => moves[symbol] ?? null;

describe("market map", () => {
  it("groups by sector with the best sector and stock first", () => {
    const map = marketMap(["XOM", "AAPL", "CVX", "NVDA", "JPM"], moveOf);
    expect(map.map((sector) => sector.sector)).toEqual([
      "Tech",
      "Banks & finance",
      "Energy",
    ]);
    expect(map[0].stocks.map((stock) => stock.symbol)).toEqual([
      "NVDA",
      "AAPL",
    ]);
    expect(map[0].average).toBeCloseTo(0.02);
    expect(map[2].average).toBeCloseTo(-0.015);
  });

  it("puts stocks still waiting for a price last", () => {
    const map = marketMap(["MSFT", "AAPL", "XOM"], moveOf);
    expect(map[0].stocks.map((stock) => stock.symbol)).toEqual([
      "AAPL",
      "MSFT",
    ]);
    // A sector with no prices yet goes after ones that have them.
    expect(marketMap(["MSFT", "XOM"], moveOf)[1].average).toBeNull();
  });

  it("sums up the day in one line", () => {
    const map = marketMap(["XOM", "AAPL", "CVX", "NVDA", "JPM"], moveOf);
    expect(mapSummary(map)).toBe(
      "3 of 5 up · strongest Tech +2.0% · weakest Energy −1.5%",
    );
    expect(mapSummary(marketMap(["MSFT"], moveOf))).toBeNull();
  });

  it("colors bigger moves more strongly", () => {
    expect(heatColor(null)).toBe("");
    expect(heatColor(0.03)).toBe("rgba(38, 166, 154, 0.75)");
    expect(heatColor(0.1)).toBe("rgba(38, 166, 154, 0.75)");
    expect(heatColor(-0.015)).toBe("rgba(239, 83, 80, 0.45)");
  });

  it("sizes tiles by company value, filling in ones still loading", () => {
    const caps: Record<string, number> = { AAPL: 4e12, NVDA: 3e12 };
    const map = marketMap(
      ["AAPL", "NVDA", "XOM", "AAPL"],
      moveOf,
      (symbol) => caps[symbol] ?? null,
    );
    const stocks = map.flatMap((sector) => sector.stocks);
    expect(stocks.map((stock) => stock.symbol).sort()).toEqual([
      "AAPL",
      "NVDA",
      "XOM",
    ]);
    const smallest = smallestCap(map);
    expect(smallest).toBe(3e12);
    const weightOf = (symbol: string, size: "value" | "equal") =>
      tileWeight(
        stocks.find((s) => s.symbol === symbol)!,
        size,
        smallest,
      );
    expect(weightOf("AAPL", "value")).toBe(4e12);
    expect(weightOf("XOM", "value")).toBe(3e12);
    expect(weightOf("AAPL", "equal")).toBe(1);
    // Before any values load, every tile is the same size.
    expect(tileWeight(stocks[0], "value", null)).toBe(1);
  });

  it("maps only real stocks, not index funds", () => {
    expect(MAP_STOCKS).toContain("AAPL");
    expect(MAP_STOCKS).not.toContain("SPY");
    expect(MAP_STOCKS).not.toContain("GOOG");
  });
});
