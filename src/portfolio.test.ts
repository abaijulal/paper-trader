import { describe, expect, it } from "vitest";
import {
  equity,
  loadAccount,
  newAccount,
  placeMarketOrder,
  realizedPnl,
  saveAccount,
  unrealizedPnl,
} from "./portfolio";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const buy = (quantity: number) => ({
  symbol: "AAPL",
  side: "buy" as const,
  quantity,
});
const sell = (quantity: number) => ({
  symbol: "AAPL",
  side: "sell" as const,
  quantity,
});

describe("paper account", () => {
  it("buying spends cash and opens a position", () => {
    const account = placeMarketOrder(newAccount(), buy(10), 200, 1);
    expect(account.cash).toBe(98_000);
    expect(account.positions.AAPL).toEqual({
      symbol: "AAPL",
      quantity: 10,
      averageCost: 200,
    });
  });

  it("averages the cost across buys", () => {
    let account = placeMarketOrder(newAccount(), buy(10), 200, 1);
    account = placeMarketOrder(account, buy(10), 210, 2);
    expect(account.positions.AAPL.averageCost).toBe(205);
  });

  it("shows open profit as the price moves", () => {
    const account = placeMarketOrder(newAccount(), buy(10), 200, 1);
    expect(unrealizedPnl(account.positions.AAPL, 203.5)).toBeCloseTo(35);
    expect(equity(account, { AAPL: 203.5 })).toBeCloseTo(100_035);
  });

  it("selling locks in profit and logs the trade", () => {
    let account = placeMarketOrder(newAccount(), buy(10), 200, 1);
    account = placeMarketOrder(account, sell(4), 205, 2);
    expect(account.positions.AAPL.quantity).toBe(6);
    expect(account.trades[0]).toMatchObject({
      side: "sell",
      quantity: 4,
      realizedPnl: 20,
    });
    expect(account.trades).toHaveLength(2);
    expect(realizedPnl(account)).toBe(20);
  });

  it("closes the position when every share is sold", () => {
    let account = placeMarketOrder(newAccount(), buy(5), 200, 1);
    account = placeMarketOrder(account, sell(5), 190, 2);
    expect(account.positions.AAPL).toBeUndefined();
    expect(account.cash).toBe(99_950);
  });

  it("refuses to spend more cash than the account has", () => {
    expect(() => placeMarketOrder(newAccount(), buy(1000), 200, 1)).toThrow(
      "Not enough cash",
    );
  });

  it("refuses to sell shares it doesn't own", () => {
    expect(() => placeMarketOrder(newAccount(), sell(1), 200, 1)).toThrow(
      "You only own 0 shares of AAPL.",
    );
  });

  it("refuses fractional or zero quantities", () => {
    expect(() => placeMarketOrder(newAccount(), buy(0), 200, 1)).toThrow(
      "whole number",
    );
    expect(() => placeMarketOrder(newAccount(), buy(1.5), 200, 1)).toThrow(
      "whole number",
    );
  });

  it("survives a reload", () => {
    const storage = memoryStorage();
    saveAccount(storage, placeMarketOrder(newAccount(), buy(3), 100, 1));
    expect(loadAccount(storage).positions.AAPL.quantity).toBe(3);
  });

  it("starts fresh if the save is damaged", () => {
    const storage = memoryStorage();
    storage.setItem("paper-account-v1", "{not json");
    expect(loadAccount(storage)).toEqual(newAccount());
  });
});
