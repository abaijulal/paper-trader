import { describe, expect, it } from "vitest";
import {
  newAccount,
  type OptionContract,
  placeMarketOrder,
  placeOptionOrder,
} from "./portfolio";
import { scenario, scenarioSymbols, signedDollars } from "./scenario";

// Mon Nov 16 2026, 3 PM UTC; the contracts expire Fri Nov 20 or Mon Nov 16.
const NOW = Date.UTC(2026, 10, 16, 15) / 1000;
const contract = (
  type: "call" | "put",
  strike: number,
  expiration = Date.UTC(2026, 10, 20) / 1000,
): OptionContract => ({
  contractSymbol: `NVDA${expiration}${type}${strike}`,
  type,
  strike,
  expiration,
});

describe("what-if scenarios", () => {
  it("moves shares by the change, long or short", () => {
    const long = placeMarketOrder(
      newAccount(),
      { symbol: "NVDA", side: "buy", quantity: 10 },
      150,
      1,
    );
    expect(scenario(long, "NVDA", 150, 0.1, {}, {}, NOW).shares).toBeCloseTo(
      150,
      6,
    );
    const short = placeMarketOrder(
      newAccount(),
      { symbol: "NVDA", side: "sell", quantity: 10 },
      150,
      1,
    );
    expect(scenario(short, "NVDA", 150, 0.1, {}, {}, NOW).shares).toBeCloseTo(
      -150,
      6,
    );
  });

  it("re-prices a bought call higher when the stock rises, lower when it falls", () => {
    const call = contract("call", 150);
    const account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: call, side: "buy", quantity: 1 },
      5,
      1,
    );
    const marks = { [call.contractSymbol]: 5 };
    const vol = { [call.contractSymbol]: 0.5 };
    const up = scenario(account, "NVDA", 150, 0.05, marks, vol, NOW).options;
    const flat = scenario(account, "NVDA", 150, 0, marks, vol, NOW).options;
    const down = scenario(account, "NVDA", 150, -0.05, marks, vol, NOW).options;
    expect(up).toBeGreaterThan(flat);
    expect(down).toBeLessThan(flat);
    // Measured from an unmoved stock, a rise helps a call more than an equal
    // fall hurts it (its value curves upward).
    expect(up - flat).toBeGreaterThan(flat - down);
  });

  it("shows a day of time decay when the stock stays put", () => {
    const call = contract("call", 150);
    const account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: call, side: "buy", quantity: 1 },
      5,
      1,
    );
    // Mark it at its own fair price today, so only the day passing changes it.
    const fair = scenario(
      account,
      "NVDA",
      150,
      0,
      { [call.contractSymbol]: 0 },
      { [call.contractSymbol]: 0.5 },
      NOW - 86_400,
    ).options;
    const today = fair / 100;
    const flat = scenario(
      account,
      "NVDA",
      150,
      0,
      { [call.contractSymbol]: today },
      { [call.contractSymbol]: 0.5 },
      NOW,
    );
    expect(flat.options).toBeLessThan(0);
  });

  it("counts a sold option against you", () => {
    const put = contract("put", 150);
    const account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: put, side: "sell", quantity: 1 },
      5,
      1,
    );
    const marks = { [put.contractSymbol]: 5 };
    const vol = { [put.contractSymbol]: 0.5 };
    expect(
      scenario(account, "NVDA", 150, -0.1, marks, vol, NOW).options,
    ).toBeLessThan(0);
  });

  it("values an option expiring by tomorrow at what it's in the money", () => {
    const call = contract("call", 150, Date.UTC(2026, 10, 16) / 1000);
    const account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: call, side: "buy", quantity: 1 },
      2,
      1,
    );
    // At 165 it's worth $15 a share, from a $2 mark: +$1,300 a contract.
    const result = scenario(
      account,
      "NVDA",
      150,
      0.1,
      { [call.contractSymbol]: 2 },
      {},
      NOW,
    );
    expect(result.options).toBeCloseTo(1300, 6);
    expect(result.missing).toBe(0);
  });

  it("leaves out an option whose volatility hasn't loaded", () => {
    const call = contract("call", 150);
    const account = placeOptionOrder(
      newAccount(),
      { underlying: "NVDA", contract: call, side: "buy", quantity: 2 },
      5,
      1,
    );
    const result = scenario(account, "NVDA", 150, 0.05, {}, {}, NOW);
    expect(result).toMatchObject({ options: 0, missing: 2 });
  });

  it("lists the stocks held, and writes dollars with a sign", () => {
    const account = placeOptionOrder(
      placeMarketOrder(
        newAccount(),
        { symbol: "TSLA", side: "buy", quantity: 1 },
        200,
        1,
      ),
      {
        underlying: "NVDA",
        contract: contract("call", 150),
        side: "buy",
        quantity: 1,
      },
      5,
      2,
    );
    expect(scenarioSymbols(account)).toEqual(["NVDA", "TSLA"]);
    expect(signedDollars(1240.4)).toBe("+$1,240");
    expect(signedDollars(-380)).toBe("−$380");
  });
});
