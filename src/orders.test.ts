import { describe, expect, it } from "vitest";
import {
  cancelOrder,
  moveOrder,
  placeLimitOrder,
  processOrders,
  setExitPlan,
} from "./orders";
import { newAccount, placeMarketOrder } from "./portfolio";

const buy = (quantity: number, extra = {}) => ({
  symbol: "AAPL",
  side: "buy" as const,
  quantity,
  ...extra,
});

describe("exit plans", () => {
  it("records the stop, target, setup, and reason with a buy", () => {
    const account = placeMarketOrder(
      newAccount(),
      buy(10, {
        stopLoss: 190,
        takeProfit: 220,
        setup: "Breakout",
        reason: "Broke above 200",
      }),
      200,
      1,
    );
    expect(account.positions.AAPL).toMatchObject({
      stopLoss: 190,
      takeProfit: 220,
    });
    expect(account.trades[0]).toMatchObject({
      setup: "Breakout",
      reason: "Broke above 200",
      stopLoss: 190,
    });
  });

  it("keeps the plan when adding shares without a new one", () => {
    let account = placeMarketOrder(
      newAccount(),
      buy(10, { stopLoss: 190 }),
      200,
      1,
    );
    account = placeMarketOrder(account, buy(5), 205, 2);
    expect(account.positions.AAPL.stopLoss).toBe(190);
  });

  it("refuses a stop above the price or a target below it", () => {
    const account = placeMarketOrder(newAccount(), buy(10), 200, 1);
    expect(() => setExitPlan(account, "AAPL", { stopLoss: 205 }, 200)).toThrow(
      "Put the stop loss below the price ($200.00).",
    );
    expect(() =>
      setExitPlan(account, "AAPL", { takeProfit: 195 }, 200),
    ).toThrow("Put the take profit above the price");
  });

  it("clears a plan with empty values", () => {
    let account = placeMarketOrder(
      newAccount(),
      buy(10, { stopLoss: 190 }),
      200,
      1,
    );
    account = setExitPlan(account, "AAPL", {}, 200);
    expect(account.positions.AAPL.stopLoss).toBeUndefined();
  });
});

describe("automatic fills", () => {
  it("sells everything when the price falls to the stop", () => {
    const account = placeMarketOrder(
      newAccount(),
      buy(10, { stopLoss: 190 }),
      200,
      1,
    );
    expect(processOrders(account, { AAPL: 191 }, 2).events).toEqual([]);
    const { account: after, events } = processOrders(
      account,
      { AAPL: 189.5 },
      3,
    );
    expect(after.positions.AAPL).toBeUndefined();
    expect(after.trades[0]).toMatchObject({ trigger: "stop", price: 189.5 });
    expect(events[0].message).toBe(
      "Stop loss hit: sold 10 AAPL at $189.50 (−$105.00).",
    );
  });

  it("sells everything when the price reaches the target", () => {
    const account = placeMarketOrder(
      newAccount(),
      buy(10, { takeProfit: 210 }),
      200,
      1,
    );
    const { account: after } = processOrders(account, { AAPL: 210 }, 2);
    expect(after.trades[0]).toMatchObject({
      trigger: "target",
      realizedPnl: 100,
    });
  });

  it("fills a limit buy once the price drops to it, with its plan", () => {
    const account = placeLimitOrder(
      newAccount(),
      buy(10, { stopLoss: 180, setup: "Pullback / dip buy" }),
      195,
      1,
    );
    expect(
      processOrders(account, { AAPL: 196 }, 2).account.orders,
    ).toHaveLength(1);
    const { account: after, events } = processOrders(
      account,
      { AAPL: 194.5 },
      3,
    );
    expect(after.orders).toEqual([]);
    expect(after.positions.AAPL).toMatchObject({ quantity: 10, stopLoss: 180 });
    expect(after.trades[0]).toMatchObject({
      trigger: "limit",
      setup: "Pullback / dip buy",
    });
    expect(events[0].message).toBe("Limit buy filled: 10 AAPL at $194.50.");
  });

  it("cancels a sell limit when a stop closes the position", () => {
    let account = placeMarketOrder(
      newAccount(),
      buy(10, { stopLoss: 190 }),
      200,
      1,
    );
    account = placeLimitOrder(
      account,
      { symbol: "AAPL", side: "sell", quantity: 10 },
      220,
      2,
    );
    const { account: after } = processOrders(account, { AAPL: 185 }, 3);
    expect(after.orders).toEqual([]);
  });
});

describe("limit orders", () => {
  it("counts other open buys against cash", () => {
    const account = placeLimitOrder(newAccount(), buy(400), 200, 1);
    expect(() => placeLimitOrder(account, buy(200), 200, 2)).toThrow(
      "Not enough cash for this order on top of your other open orders.",
    );
  });

  it("can't sell more than is owned in one go", () => {
    const account = placeMarketOrder(newAccount(), buy(5), 200, 1);
    expect(() =>
      placeLimitOrder(
        account,
        { symbol: "AAPL", side: "sell", quantity: 6 },
        210,
        2,
      ),
    ).toThrow("You own 5 AAPL. Sell up to that");
  });

  it("can be moved and cancelled", () => {
    let account = placeLimitOrder(newAccount(), buy(10), 195, 1);
    const id = account.orders[0].id;
    account = moveOrder(account, id, 190);
    expect(account.orders[0].limitPrice).toBe(190);
    expect(cancelOrder(account, id).orders).toEqual([]);
  });
});

describe("short positions", () => {
  const short = (quantity: number, extra = {}) => ({
    symbol: "AAPL",
    side: "sell" as const,
    quantity,
    ...extra,
  });

  it("puts a short's stop above the price and target below", () => {
    const account = placeMarketOrder(newAccount(), short(10), 200, 1);
    expect(() => setExitPlan(account, "AAPL", { stopLoss: 195 }, 200)).toThrow(
      "Put the stop loss above the price ($200.00) for a short.",
    );
    expect(() =>
      setExitPlan(account, "AAPL", { takeProfit: 205 }, 200),
    ).toThrow("Put the take profit below the price ($200.00) for a short.");
  });

  it("buys back a short when the price rises to its stop", () => {
    const account = placeMarketOrder(
      newAccount(),
      short(10, { stopLoss: 205, takeProfit: 190 }),
      200,
      1,
    );
    expect(processOrders(account, { AAPL: 203 }, 2).events).toEqual([]);
    const { account: after, events } = processOrders(
      account,
      { AAPL: 205.5 },
      3,
    );
    expect(after.positions.AAPL).toBeUndefined();
    expect(after.trades[0]).toMatchObject({ side: "buy", trigger: "stop" });
    expect(events[0].message).toBe(
      "Stop loss hit: bought back 10 AAPL at $205.50 (−$55.00).",
    );
  });

  it("takes profit on a short when the price falls to its target", () => {
    const account = placeMarketOrder(
      newAccount(),
      short(10, { takeProfit: 190 }),
      200,
      1,
    );
    const { account: after } = processOrders(account, { AAPL: 189 }, 2);
    expect(after.trades[0]).toMatchObject({
      trigger: "target",
      realizedPnl: 110,
    });
  });

  it("opens a short with a sell limit above the price", () => {
    const account = placeLimitOrder(newAccount(), short(10), 210, 1);
    const { account: after } = processOrders(account, { AAPL: 211 }, 2);
    expect(after.positions.AAPL.quantity).toBe(-10);
  });
});
