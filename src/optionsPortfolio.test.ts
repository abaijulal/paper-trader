import { describe, expect, it } from "vitest";
import {
  buyingPower,
  equity,
  loadAccount,
  newAccount,
  openPnl,
  optionBackings,
  optionCollateral,
  type OptionContract,
  placeMarketOrder,
  placeOptionOrder,
  settleExpiredOptions,
  sideLabel,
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
const put: OptionContract = {
  contractSymbol: "AAPL261030P00350000",
  type: "put",
  strike: 350,
  expiration: OCT_30,
};
const higherCall: OptionContract = {
  contractSymbol: "AAPL261030C00360000",
  type: "call",
  strike: 360,
  expiration: OCT_30,
};
const buyCalls = (quantity: number) => ({
  underlying: "AAPL",
  contract: call,
  side: "buy" as const,
  quantity,
});
const sell = (contract: OptionContract, quantity: number) => ({
  underlying: "AAPL",
  contract,
  side: "sell" as const,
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

  it("refuses an order that would flip a long into a short", () => {
    const account = placeOptionOrder(newAccount(), buyCalls(1), 3.5, 1);
    expect(() => placeOptionOrder(account, sell(call, 2), 3.5, 2)).toThrow(
      "You hold 1 AAPL 350 Call Oct 30. Sell it to close first, then sell to open.",
    );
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

describe("selling options to open", () => {
  it("collects the premium and holds a negative number of contracts", () => {
    const account = placeOptionOrder(newAccount(), sell(put, 2), 3, 1);
    expect(account.cash).toBe(100_600);
    expect(account.options[put.contractSymbol]).toMatchObject({
      quantity: -2,
      averageCost: 3,
    });
    expect(sideLabel(account.trades[0])).toBe("Sell to open");
  });

  it("sets aside the strike's worth of cash for a short put", () => {
    const account = placeOptionOrder(newAccount(), sell(put, 1), 3, 1);
    expect(optionBackings(account)).toEqual([
      { kind: "cash", collateral: 35_000 },
    ]);
    expect(buyingPower(account)).toBe(100_300 - 35_000);
  });

  it("refuses a sale whose collateral is more than the cash available", () => {
    expect(() => placeOptionOrder(newAccount(), sell(put, 3), 3, 1)).toThrow(
      "Not enough cash to sell to open: this sets aside 105000.00 as collateral until you buy it back, and you have 100000.00 available.",
    );
  });

  it("needs no collateral for a call covered by 100 shares", () => {
    let account = placeMarketOrder(
      newAccount(),
      { symbol: "AAPL", side: "buy", quantity: 100 },
      340,
      1,
    );
    account = placeOptionOrder(account, sell(call, 1), 3, 2);
    expect(optionBackings(account)).toEqual([
      { kind: "shares", collateral: 0 },
    ]);
    // A second call isn't covered: the shares only back one contract.
    account = placeOptionOrder(account, sell(call, 1), 3, 3);
    expect(optionCollateral(account)).toBe(35_000);
  });

  it("sets aside only the gap between strikes for a spread", () => {
    let account = placeOptionOrder(
      newAccount(),
      { ...buyCalls(1), contract: higherCall },
      1,
      1,
    );
    account = placeOptionOrder(account, sell(call, 1), 3, 2);
    expect(optionBackings(account)).toEqual([
      { kind: "spread", collateral: 1000 },
    ]);
    // Selling the bought call again leaves the short with cash backing only.
    account = placeOptionOrder(account, { ...sell(higherCall, 1) }, 1, 3);
    expect(optionBackings(account)).toEqual([
      { kind: "cash", collateral: 35_000 },
    ]);
  });

  it("sets aside nothing when the bought call has the lower strike", () => {
    // A bull call spread: the bought 350 call is worth more than the sold 360 call at any price.
    let account = placeOptionOrder(newAccount(), buyCalls(1), 3, 1);
    account = placeOptionOrder(account, sell(higherCall, 1), 1, 2);
    expect(optionBackings(account)).toEqual([
      { kind: "spread", collateral: 0 },
    ]);
  });

  it("buying to close locks in the premium kept", () => {
    let account = placeOptionOrder(newAccount(), sell(call, 2), 3, 1);
    account = placeOptionOrder(account, buyCalls(2), 1, 2);
    expect(account.trades[0].realizedPnl).toBe(400);
    expect(sideLabel(account.trades[0])).toBe("Buy to close");
    expect(account.options).toEqual({});
    expect(account.cash).toBe(100_400);
  });

  it("counts a short's loss when the premium rises", () => {
    const account = placeOptionOrder(newAccount(), sell(call, 1), 3.5, 1);
    const prices = { [call.contractSymbol]: 4 };
    expect(openPnl(account, prices)).toBe(-50);
    expect(equity(account, prices)).toBe(100_350 - 400);
  });

  it("refuses to buy more than it is short in one order", () => {
    const account = placeOptionOrder(newAccount(), sell(call, 1), 3, 1);
    expect(() => placeOptionOrder(account, buyCalls(2), 3, 2)).toThrow(
      "You're short 1 AAPL 350 Call Oct 30. Buy 1 to close first, then buy more.",
    );
  });

  it("buys back an expired short at what it owes", () => {
    const account = placeOptionOrder(newAccount(), sell(call, 1), 3.5, 1);
    const settled = settleExpiredOptions(
      account,
      { AAPL: 356 },
      OCT_30 + 21 * 3600,
    );
    expect(settled.options).toEqual({});
    expect(settled.cash).toBe(100_350 - 600);
    expect(settled.trades[0]).toMatchObject({
      side: "buy",
      note: "Expired in the money",
      realizedPnl: -250,
    });
  });

  it("keeps the whole premium when a short expires worthless", () => {
    const account = placeOptionOrder(newAccount(), sell(call, 1), 3.5, 1);
    const settled = settleExpiredOptions(
      account,
      { AAPL: 340 },
      OCT_30 + 21 * 3600,
    );
    expect(settled.cash).toBe(100_350);
    expect(settled.trades[0]).toMatchObject({
      note: "Expired worthless",
      realizedPnl: 350,
    });
  });
});
