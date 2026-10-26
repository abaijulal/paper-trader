import { describe, expect, it } from "vitest";
import { breakeven, payoffCurve } from "./payoff";

const call = {
  type: "call" as const,
  strike: 100,
  premium: 2,
  contracts: 1,
  spot: 100,
  volatility: 0.3,
  years: 0.1,
};

describe("option payoff", () => {
  it("finds the breakeven at expiration", () => {
    expect(breakeven(call)).toBe(102);
    expect(breakeven({ ...call, type: "put" })).toBe(98);
  });

  it("loses at most the premium paid and gains above breakeven", () => {
    const curve = payoffCurve(call);
    const worst = Math.min(...curve.map((point) => point.atExpiration));
    expect(worst).toBeCloseTo(-200);
    const high = curve[curve.length - 1];
    expect(high.atExpiration).toBeCloseTo((high.price - 102) * 100);
  });

  it("covers today's price, the strike, and breakeven", () => {
    const prices = payoffCurve({ ...call, spot: 90 }).map((p) => p.price);
    expect(prices[0]).toBeLessThan(90);
    expect(prices[prices.length - 1]).toBeGreaterThan(102);
  });

  it("is worth more today than at expiration, from time left", () => {
    const atStrike = payoffCurve(call).reduce((best, point) =>
      Math.abs(point.price - 100) < Math.abs(best.price - 100) ? point : best,
    );
    expect(atStrike.today).toBeGreaterThan(atStrike.atExpiration);
  });
});
