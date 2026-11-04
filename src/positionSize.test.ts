import { describe, expect, it } from "vitest";
import { sizePosition } from "./positionSize";

const base = {
  accountValue: 100_000,
  riskPercent: 1,
  entry: 755,
  stop: 745,
  available: 100_000,
};

describe("position size calculator", () => {
  it("sizes a buy so the stop loses about 1% of the account", () => {
    expect(sizePosition(base)).toEqual({
      shares: 100,
      riskPerShare: 10,
      riskBudget: 1000,
      riskAtStop: 1000,
      limitedByCash: false,
    });
  });

  it("rounds down so the loss never goes over the budget", () => {
    const size = sizePosition({ ...base, stop: 748, available: 200_000 });
    expect(size).toMatchObject({ shares: 142, limitedByCash: false });
    expect(typeof size !== "string" && size.riskAtStop).toBeLessThan(1000);
  });

  it("sizes a short from a stop above the price", () => {
    expect(sizePosition({ ...base, stop: 765 })).toMatchObject({
      shares: 100,
    });
  });

  it("cuts the size to what the cash can buy", () => {
    expect(
      sizePosition({ ...base, stop: 754, available: 50_000 }),
    ).toMatchObject({ shares: 66, limitedByCash: true });
  });

  it("explains inputs it can't size", () => {
    expect(sizePosition({ ...base, riskPercent: 0 })).toContain("0.1%");
    expect(sizePosition({ ...base, stop: 0 })).toBe(
      "Set a stop loss to size the trade.",
    );
    expect(sizePosition({ ...base, stop: 755 })).toContain("at the price");
    expect(sizePosition({ ...base, riskPercent: 0.001 })).toContain(
      "Even 1 share",
    );
    expect(sizePosition({ ...base, available: 100 })).toBe(
      "Not enough cash for even 1 share.",
    );
  });
});
