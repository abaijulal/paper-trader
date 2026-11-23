import { describe, expect, it } from "vitest";
import { sharpeReport } from "./sharpe";
import type { ClosedTrade } from "./tradeStats";

function closed(returnFraction: number, hadStop = true): ClosedTrade {
  const entryPrice = 100;
  return {
    tradeId: "t1",
    label: "AAPL",
    symbol: "AAPL",
    kind: "stock",
    quantity: 10,
    entryPrice,
    exitPrice: entryPrice * (1 + returnFraction),
    pnl: entryPrice * 10 * returnFraction,
    returnFraction,
    openedAt: 0,
    closedAt: 60_000,
    holdMinutes: 1,
    exit: "by hand",
    hadStop,
  };
}

describe("Sharpe ratio", () => {
  it("needs at least two closed trades", () => {
    expect(sharpeReport([])).toBeNull();
    expect(sharpeReport([closed(0.02)])).toBeNull();
  });

  it("is the average trade return divided by how much returns swing", () => {
    // Returns 1%, 3%: mean 2%, sample spread √2 %.
    const report = sharpeReport([closed(0.01), closed(0.03)]);
    expect(report?.value).toBeCloseTo(0.02 / Math.sqrt(0.0002), 6);
    expect(report?.rating).toBe("Strong");
  });

  it("changes after another trade closes", () => {
    const before = sharpeReport([closed(0.01), closed(0.03)]);
    const after = sharpeReport([closed(0.01), closed(0.03), closed(-0.05)]);
    expect(after?.value).toBeLessThan(before!.value);
  });

  it("calls a losing record losing and suggests fixes", () => {
    const report = sharpeReport([
      closed(0.01, false),
      closed(-0.06, false),
      closed(-0.04, false),
    ]);
    expect(report?.value).toBeLessThan(0);
    expect(report?.rating).toBe("Losing");
    expect(report?.tips.length).toBeGreaterThan(0);
    expect(report?.tips.some((tip) => /stop loss/i.test(tip))).toBe(true);
  });

  it("does not call break-even trades strong", () => {
    const report = sharpeReport([closed(0), closed(0)]);
    expect(report?.value).toBe(0);
    expect(report?.rating).toBe("Weak");
  });

  it("places the marker on the bar between 0 and 1", () => {
    for (const returns of [
      [0.01, 0.03],
      [-0.06, -0.04],
      [0.5, -0.5],
    ]) {
      const report = sharpeReport(returns.map((r) => closed(r)));
      expect(report!.position).toBeGreaterThanOrEqual(0);
      expect(report!.position).toBeLessThanOrEqual(1);
    }
  });
});
