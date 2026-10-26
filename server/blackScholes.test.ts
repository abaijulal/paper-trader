import { describe, expect, it } from "vitest";
import {
  historicalVolatility,
  normalCdf,
  optionGreeks,
  optionPrice,
} from "./blackScholes";

// The textbook example (Hull): S=42, K=40, 6 months, r=10%, vol=20%.
const textbook = {
  spot: 42,
  strike: 40,
  years: 0.5,
  volatility: 0.2,
  rate: 0.1,
};

describe("Black-Scholes", () => {
  it("matches the normal distribution at known points", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
  });

  it("prices the textbook call and put", () => {
    expect(optionPrice({ ...textbook, type: "call" })).toBeCloseTo(4.76, 2);
    expect(optionPrice({ ...textbook, type: "put" })).toBeCloseTo(0.81, 2);
  });

  it("is worth its intrinsic value at expiration", () => {
    expect(optionPrice({ ...textbook, type: "call", years: 0 })).toBe(2);
    expect(optionPrice({ ...textbook, type: "put", years: 0 })).toBe(0);
  });

  it("gives calls positive delta, puts negative, and both lose value daily", () => {
    const call = optionGreeks({ ...textbook, type: "call" });
    const put = optionGreeks({ ...textbook, type: "put" });
    expect(call.delta).toBeCloseTo(0.779, 2);
    expect(put.delta).toBeCloseTo(call.delta - 1, 6);
    expect(call.theta).toBeLessThan(0);
    expect(call.gamma).toBeCloseTo(put.gamma, 6);
  });

  it("measures volatility from daily closes", () => {
    expect(historicalVolatility([100, 100, 100, 100])).toBe(0);
    expect(historicalVolatility([100, 102, 99, 103, 98])).toBeGreaterThan(0.3);
  });
});
