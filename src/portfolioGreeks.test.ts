import { describe, expect, it } from "vitest";
import { greeksLine, portfolioGreeks } from "./portfolioGreeks";
import {
  newAccount,
  type OptionContract,
  placeMarketOrder,
  placeOptionOrder,
} from "./portfolio";

const FRI = Date.UTC(2026, 10, 20) / 1000;
const contract = (type: "call" | "put", strike: number): OptionContract => ({
  contractSymbol: `NVDA261120${type === "call" ? "C" : "P"}${strike}`,
  type,
  strike,
  expiration: FRI,
});
const call155 = contract("call", 155);
const put150 = contract("put", 150);

/** Per-share Greeks: easy numbers to check by hand. */
const greeks = {
  [call155.contractSymbol]: { delta: 0.5, gamma: 0.03, theta: -0.2, vega: 0.1 },
  [put150.contractSymbol]: {
    delta: -0.3,
    gamma: 0.02,
    theta: -0.15,
    vega: 0.08,
  },
};

describe("portfolio Greeks", () => {
  it("adds up bought and sold options, contract by contract", () => {
    let account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: call155, side: "buy", quantity: 2 },
      5,
      1,
    );
    account = placeOptionOrder(
      account,
      { underlying: "NVDA", contract: put150, side: "sell", quantity: 1 },
      3,
      2,
    );
    const summary = portfolioGreeks(account, greeks);
    // Calls: 0.5 × 200 = +100. Sold put: −(−0.3) × 100 = +30.
    expect(summary.bySymbol).toEqual([{ symbol: "NVDA", perDollar: 130 }]);
    // Calls lose 0.2 × 200 = 40 a day; the sold put earns 0.15 × 100 = 15.
    expect(summary.thetaPerDay).toBeCloseTo(-25, 6);
    expect(summary.vegaPerPoint).toBeCloseTo(20 - 8, 6);
    expect(greeksLine(summary)).toBe(
      "Per $1 up: NVDA +$130 · Time decay −$25/day · Volatility +1%: +$12",
    );
  });

  it("counts shares in the same stock, one dollar each", () => {
    let account = placeMarketOrder(
      newAccount(),
      { symbol: "NVDA", side: "buy", quantity: 100 },
      150,
      1,
    );
    account = placeOptionOrder(
      account,
      { underlying: "NVDA", contract: call155, side: "sell", quantity: 1 },
      5,
      2,
    );
    // A covered call: 100 shares minus 0.5 × 100.
    expect(portfolioGreeks(account, greeks).bySymbol).toEqual([
      { symbol: "NVDA", perDollar: 50 },
    ]);
  });

  it("says how many contracts are still loading", () => {
    const account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: call155, side: "buy", quantity: 3 },
      5,
      1,
    );
    const summary = portfolioGreeks(account, {});
    expect(summary.missing).toBe(3);
    expect(greeksLine(summary)).toBe("3 contracts still loading");
  });

  it("is empty with no options", () => {
    const summary = portfolioGreeks(newAccount(), greeks);
    expect(summary.hasOptions).toBe(false);
    expect(greeksLine(summary)).toBe("");
  });
});
