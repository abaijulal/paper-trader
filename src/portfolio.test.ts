import { describe, expect, it } from "vitest";
import {
  buyingPower,
  closePosition,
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

  it("shorts a stock it doesn't own and profits when it falls", () => {
    let account = placeMarketOrder(newAccount(), sell(10), 200, 1);
    expect(account.positions.AAPL).toMatchObject({
      quantity: -10,
      averageCost: 200,
    });
    expect(account.cash).toBe(102_000);
    expect(equity(account, { AAPL: 190 })).toBe(100_100);
    expect(unrealizedPnl(account.positions.AAPL, 190)).toBe(100);
    account = placeMarketOrder(account, buy(10), 190, 2);
    expect(account.positions.AAPL).toBeUndefined();
    expect(account.trades[0].realizedPnl).toBe(100);
    expect(account.cash).toBe(100_100);
  });

  it("sets aside cash for shorts, so they can't exceed the account", () => {
    const account = placeMarketOrder(newAccount(), sell(400), 200, 1);
    expect(buyingPower(account)).toBe(20_000);
    expect(() => placeMarketOrder(account, sell(101), 200, 2)).toThrow(
      "Not enough cash to short",
    );
    expect(() =>
      placeMarketOrder(account, { ...buy(101), symbol: "TSLA" }, 200, 2),
    ).toThrow("Not enough cash");
  });

  it("won't flip from long to short (or back) in one order", () => {
    const long = placeMarketOrder(newAccount(), buy(5), 200, 1);
    expect(() => placeMarketOrder(long, sell(10), 200, 2)).toThrow(
      "You own 5 AAPL. Sell those first, then short.",
    );
    const short = placeMarketOrder(newAccount(), sell(5), 200, 1);
    expect(() => placeMarketOrder(short, buy(10), 200, 2)).toThrow(
      "You're short 5 AAPL. Buy 5 to cover first, then buy more.",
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

describe("closePosition", () => {
  const bought = placeMarketOrder(newAccount(), buy(10), 100, 1);

  it("sells every share of a long at the given price", () => {
    const after = closePosition(bought, "AAPL", "all", 110, 2);
    expect(after.positions.AAPL).toBeUndefined();
    expect(after.trades[0]).toMatchObject({ side: "sell", quantity: 10 });
    expect(realizedPnl(after)).toBe(100);
  });

  it("sells half, rounded down, and keeps the rest", () => {
    const after = closePosition(
      placeMarketOrder(newAccount(), buy(7), 100, 1),
      "AAPL",
      "half",
      100,
      2,
    );
    expect(after.positions.AAPL.quantity).toBe(4);
  });

  it("buys back a short instead of selling more", () => {
    const shorted = placeMarketOrder(newAccount(), sell(5), 100, 1);
    const after = closePosition(shorted, "AAPL", "all", 90, 2);
    expect(after.positions.AAPL).toBeUndefined();
    expect(after.trades[0]).toMatchObject({ side: "buy", quantity: 5 });
  });

  it("refuses a stock you don't hold", () => {
    expect(() => closePosition(newAccount(), "AAPL", "all", 100, 1)).toThrow(
      "no AAPL position",
    );
  });
});
