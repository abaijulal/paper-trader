import { describe, expect, it } from "vitest";
import {
  equity,
  loadAccount,
  newAccount,
  openPnl,
  type OptionContract,
  placeOptionOrder,
  settleExpiredOptions,
  tradeLabel,
  tradeTotal,
} from "./portfolio";

// Fri Oct 30 2026, midnight UTC.
const OCT_30 = Date.UTC(2026, 9, 30) / 1000;
const call: OptionContract = {
  contractSymbol: "AAPL261030C00350000",
  type: "call",
  strike: 350,
  expiration: OCT_30,
};
const buyCalls = (quantity: number) => ({
  underlying: "AAPL",
  contract: call,
  side: "buy" as const,
  quantity,
});

describe("options in the paper account", () => {
  it("charges 100 shares' worth of premium per contract", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(2), 3.5, 1);
    expect(account.cash).toBe(99_300);
    expect(account.options[call.contractSymbol]).toMatchObject({
      quantity: 2,
      averageCost: 3.5,
      underlying: "AAPL",
    });
  });

  it("values contracts at their mark and counts their profit", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(2), 3.5, 1);
    const prices = { [call.contractSymbol]: 4 };
    expect(equity(account, prices)).toBe(100_100);
    expect(openPnl(account, prices)).toBe(100);
  });

  it("selling to close locks in profit per contract", () => {
    let account = placeOptionOrder(newAccount(), buyCalls(2), 3.5, 1);
    account = placeOptionOrder(account, { ...buyCalls(1), side: "sell" }, 5, 2);
    expect(account.trades[0].realizedPnl).toBe(150);
    expect(account.options[call.contractSymbol].quantity).toBe(1);
  });

  it("refuses to sell contracts it doesn't hold", () => {
    expect(() =>
      placeOptionOrder(newAccount(), { ...buyCalls(1), side: "sell" }, 5, 1),
    ).toThrow("You only own 0 contracts of AAPL 350 Call Oct 30.");
  });

  it("pays out an in-the-money option at expiration", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(1), 3.5, 1);
    const afterClose = OCT_30 + 21 * 3600;
    const settled = settleExpiredOptions(account, { AAPL: 356 }, afterClose);
    expect(settled.options).toEqual({});
    expect(settled.cash).toBe(99_650 + 600);
    expect(settled.trades[0]).toMatchObject({
      note: "Expired in the money",
      realizedPnl: 250,
    });
  });

  it("closes an out-of-the-money option at zero", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(1), 3.5, 1);
    const settled = settleExpiredOptions(
      account,
      { AAPL: 340 },
      OCT_30 + 21 * 3600,
    );
    expect(settled.trades[0]).toMatchObject({
      note: "Expired worthless",
      realizedPnl: -350,
    });
  });

  it("leaves options alone before they expire", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(1), 3.5, 1);
    expect(settleExpiredOptions(account, { AAPL: 340 }, OCT_30)).toBe(account);
  });

  it("labels option trades and totals them per contract", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(2), 3.5, 1);
    expect(tradeLabel(account.trades[0])).toBe("AAPL 350 Call Oct 30");
    expect(tradeTotal(account.trades[0])).toBe(700);
  });

  it("loads accounts saved before options existed", () => {
    const storage = new Map<string, string>([
      [
        "paper-account-v1",
        JSON.stringify({ cash: 5, positions: {}, trades: [] }),
      ],
    ]);
    const account = loadAccount({
      getItem: (key) => storage.get(key) ?? null,
      setItem: () => {},
    });
    expect(account.options).toEqual({});
  });
});
