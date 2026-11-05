import { describe, expect, it } from "vitest";
import { planProblem, simulateInvesting } from "./investCalc";
import type { Candle } from "./marketApi";

/** One candle on each given date, closing at the given price. */
function candlesOn(days: [string, number][]): Candle[] {
  return days.map(([date, close]) => ({
    time: Date.parse(`${date}T09:30:00Z`) / 1000,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
  }));
}

const prices = candlesOn([
  ["2024-01-02", 100],
  ["2024-01-15", 110],
  ["2024-02-01", 50],
  ["2024-02-20", 80],
  ["2024-03-01", 200],
]);

describe("what if I'd invested", () => {
  it("buys once and holds to the end", () => {
    const result = simulateInvesting(prices, "2024-01-01", 1000, "once")!;
    // 10 shares at $100, worth $200 each at the end.
    expect(result).toMatchObject({
      invested: 1000,
      value: 2000,
      gain: 1000,
      returnFraction: 1,
      buys: 1,
      startDate: "2024-01-02",
    });
  });

  it("buys on the first trading day of each month", () => {
    const result = simulateInvesting(prices, "2024-01-01", 100, "monthly")!;
    // $100 at 100, at 50, and at 200: 1 + 2 + 0.5 = 3.5 shares.
    expect(result.buys).toBe(3);
    expect(result.invested).toBe(300);
    expect(result.shares).toBeCloseTo(3.5);
    expect(result.value).toBeCloseTo(700);
    // The chart line for money put in steps up each month.
    expect(result.points.map((point) => point.invested)).toEqual([
      100, 100, 200, 200, 300,
    ]);
  });

  it("starts on the next trading day when the date is a holiday or weekend", () => {
    expect(
      simulateInvesting(prices, "2024-01-16", 100, "once")!.startDate,
    ).toBe("2024-02-01");
    expect(simulateInvesting(prices, "2030-01-01", 100, "once")).toBeNull();
  });

  it("explains a plan it can't work out", () => {
    expect(planProblem(0, "2024-01-01")).toContain("amount");
    expect(planProblem(Number.NaN, "2024-01-01")).toContain("amount");
    expect(planProblem(100, "")).toBe("Pick a start date.");
    expect(planProblem(100, "2024-01-01")).toBeNull();
  });
});
