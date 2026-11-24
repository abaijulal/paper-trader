import { describe, expect, it } from "vitest";
import { chanceBelow, chanceOfProfit, chanceText } from "./chanceOfProfit";
import type { Leg } from "./optionStrategies";

const call = (side: Leg["side"], strike: number, price: number): Leg => ({
  kind: "call",
  side,
  strike,
  price,
});
const put = (side: Leg["side"], strike: number, price: number): Leg => ({
  kind: "put",
  side,
  strike,
  price,
});

/** The chance of finishing above `price` (100 stock, 30% IV, 30 days). */
const above = (price: number) => 1 - chanceBelow(price, 100, 0.3, 30 / 365);
const between = (low: number, high: number) =>
  chanceBelow(high, 100, 0.3, 30 / 365) - chanceBelow(low, 100, 0.3, 30 / 365);
const chance = (legs: Leg[]) => chanceOfProfit(legs, 100, 0.3, 30 / 365);

describe("chanceBelow", () => {
  it("matches the textbook value: 100 stock, 20% IV, 1 year, no interest", () => {
    // d2 = -0.1, so the chance of finishing above 100 is N(-0.1) ≈ 0.4602.
    expect(chanceBelow(100, 100, 0.2, 1, 0)).toBeCloseTo(0.5398, 3);
  });

  it("is 0 at a price of 0, 1 at no limit, and rises with the price", () => {
    expect(chanceBelow(0, 100, 0.3, 0.1)).toBe(0);
    expect(chanceBelow(Infinity, 100, 0.3, 0.1)).toBe(1);
    expect(chanceBelow(90, 100, 0.3, 0.1)).toBeLessThan(
      chanceBelow(110, 100, 0.3, 0.1),
    );
  });

  it("spreads out with more volatility", () => {
    // A far price is likelier to be reached when the stock swings more.
    expect(chanceBelow(80, 100, 0.6, 0.1)).toBeGreaterThan(
      chanceBelow(80, 100, 0.2, 0.1),
    );
  });
});

describe("chanceOfProfit", () => {
  it("a bought call profits above strike plus premium", () => {
    expect(chance([call("buy", 100, 4)])).toBeCloseTo(above(104), 3);
  });

  it("a bought put profits below strike minus premium", () => {
    expect(chance([put("buy", 100, 3)])).toBeCloseTo(1 - above(97), 3);
  });

  it("selling is the other side of buying", () => {
    const bought = chance([call("buy", 105, 2)])!;
    const sold = chance([call("sell", 105, 2)])!;
    expect(bought + sold).toBeCloseTo(1, 6);
    expect(sold).toBeGreaterThan(0.5);
  });

  it("an iron condor profits between its two breakevens", () => {
    const condor = [
      put("buy", 85, 0.5),
      put("sell", 90, 1.2),
      call("sell", 110, 1.1),
      call("buy", 115, 0.4),
    ];
    // Collects 1.40, so breakevens are 88.60 and 111.40.
    expect(chance(condor)).toBeCloseTo(between(88.6, 111.4), 3);
    expect(chance(condor)).toBeGreaterThan(0.5);
  });

  it("a long straddle profits outside its two breakevens", () => {
    const straddle = [call("buy", 100, 3.5), put("buy", 100, 3.4)];
    expect(chance(straddle)).toBeCloseTo(1 - between(93.1, 106.9), 3);
  });

  it("counts shares too: a covered call profits above stock price minus premium", () => {
    const covered: Leg[] = [
      { kind: "stock", side: "buy", strike: 0, price: 100 },
      call("sell", 105, 1.5),
    ];
    expect(chance(covered)).toBeCloseTo(above(98.5), 3);
  });

  it("is null without legs, price, volatility, or time", () => {
    expect(chanceOfProfit([], 100, 0.3, 0.1)).toBe(null);
    expect(chanceOfProfit([call("buy", 100, 2)], 0, 0.3, 0.1)).toBe(null);
    expect(chanceOfProfit([call("buy", 100, 2)], 100, 0, 0.1)).toBe(null);
    expect(chanceOfProfit([call("buy", 100, 2)], 100, 0.3, 0)).toBe(null);
  });
});

describe("chanceText", () => {
  it("rounds to a whole percent but never says 0% or 100%", () => {
    expect(chanceText(0.384)).toBe("38%");
    expect(chanceText(0.001)).toBe("under 1%");
    expect(chanceText(0.999)).toBe("over 99%");
  });
});
