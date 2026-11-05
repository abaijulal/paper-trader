import { describe, expect, it } from "vitest";
import { newAccount } from "./portfolio";
import {
  beta,
  drawdown,
  portfolioBeta,
  riskReport,
  riskWarnings,
} from "./risk";
import { sectorOf } from "./sectors";

/** $40k cash, 300 NVDA at $200 with a $190 stop ($60k), short 50 TSLA at $400 with no stop. */
function account() {
  return {
    ...newAccount(),
    cash: 60_000,
    positions: {
      NVDA: { symbol: "NVDA", quantity: 300, averageCost: 180, stopLoss: 190 },
      TSLA: { symbol: "TSLA", quantity: -50, averageCost: 400 },
    },
  };
}
const prices = { NVDA: 200, TSLA: 400 };

describe("risk dashboard", () => {
  it("works out where the money is and what the stops would lose", () => {
    const report = riskReport(account(), prices);
    // 60,000 cash + 60,000 NVDA − 20,000 owed on the TSLA short = 100,000.
    expect(report.accountValue).toBe(100_000);
    expect(report.longValue).toBe(60_000);
    expect(report.shortValue).toBe(20_000);
    expect(report.invested).toBeCloseTo(0.8);
    expect(report.holdings.map((h) => [h.name, h.share])).toEqual([
      ["NVDA", 0.6],
      ["TSLA", 0.2],
    ]);
    // NVDA's stop is $10 below: 300 × 10.
    expect(report.stopRisk).toBe(3000);
    expect(report.noStop).toEqual(["TSLA"]);
  });

  it("groups holdings by sector", () => {
    expect(sectorOf("NVDA")).toBe("Tech");
    expect(sectorOf("ZZZZ")).toBe("Other");
    const report = riskReport(account(), prices);
    expect(report.sectors.map((s) => [s.name, s.share])).toEqual([
      ["Tech", 0.6],
      ["Consumer", 0.2],
    ]);
  });

  it("warns in plain words about concentration, missing stops, and sectors", () => {
    const warnings = riskWarnings(riskReport(account(), prices), {
      worst: 0,
      current: 0,
    });
    expect(warnings[0]).toContain("60% of your account is in NVDA");
    expect(warnings.some((w) => w.startsWith("TSLA has no stop loss"))).toBe(
      true,
    );
    expect(warnings.some((w) => w.includes("in Tech"))).toBe(true);
    expect(
      riskWarnings(riskReport(newAccount(), {}), { worst: 0, current: 0 }),
    ).toEqual([]);
  });

  it("finds the worst fall from a peak", () => {
    const history = [100, 120, 90, 110, 105].map((value, time) => ({
      time,
      value,
    }));
    const fall = drawdown(history);
    expect(fall.worst).toBeCloseTo(-0.25); // 120 down to 90
    expect(fall.current).toBeCloseTo(105 / 120 - 1);
    expect(fall.peak).toBe(120);
    expect(drawdown([]).worst).toBe(0);
  });

  it("measures how much a stock moves with the market", () => {
    // The market wiggles; the stock does exactly double each day's move.
    const market = [100];
    const stock = [100];
    for (let i = 1; i <= 30; i++) {
      const move = (i % 3) * 0.005 - 0.004;
      market.push(market[i - 1] * (1 + move));
      stock.push(stock[i - 1] * (1 + 2 * move));
    }
    expect(beta(stock, market)).toBeCloseTo(2, 5);
    expect(beta(stock.slice(0, 10), market.slice(0, 10))).toBeNull();
  });

  it("weights each holding's beta by its value, with shorts counting against", () => {
    const report = riskReport(account(), prices);
    // 0.6 × 2 (NVDA) + (−0.2) × 1.5 (TSLA short) = 0.9.
    expect(
      portfolioBeta(
        report.holdings,
        { NVDA: 2, TSLA: 1.5 },
        report.accountValue,
      ),
    ).toBeCloseTo(0.9);
    expect(portfolioBeta([], {}, 100)).toBeNull();
  });
});
