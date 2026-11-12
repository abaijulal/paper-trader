import { describe, expect, it } from "vitest";
import {
  bracketText,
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
    expect(events[0].message).toBe(
      "Limit buy filled: 10 AAPL at $194.50. Bracket set: stop $180.00.",
    );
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
      "Stop loss hit: bought back 10 AAPL at $205.50 (−$55.00). Your target is cancelled.",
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

describe("trailing stops", () => {
  const trailing = (amount: number, unit: "$" | "%") =>
    placeMarketOrder(
      newAccount(),
      buy(10, { trail: { amount, unit } }),
      200,
      1,
    );

  it("starts the stop the trail's distance below the fill price", () => {
    expect(trailing(0.5, "$").positions.AAPL.stopLoss).toBe(199.5);
    expect(trailing(2, "%").positions.AAPL.stopLoss).toBe(196);
  });

  it("moves up with new highs and never back down", () => {
    let account = trailing(0.5, "$");
    for (const price of [201, 200.7, 202.25, 201.9]) {
      account = processOrders(account, { AAPL: price }, 2).account;
    }
    expect(account.positions.AAPL.stopLoss).toBe(201.75);
  });

  it("sells when the price falls the trail's distance from its high", () => {
    let account = trailing(0.5, "$");
    account = processOrders(account, { AAPL: 203 }, 2).account;
    const { account: after, events } = processOrders(
      account,
      { AAPL: 202.5 },
      3,
    );
    expect(after.positions.AAPL).toBeUndefined();
    expect(after.trades[0]).toMatchObject({ trigger: "stop", price: 202.5 });
    expect(events[0].message).toContain("Trailing stop hit");
  });

  it("follows a short downward", () => {
    let account = placeMarketOrder(
      newAccount(),
      { ...buy(5, { trail: { amount: 1, unit: "$" } }), side: "sell" },
      200,
      1,
    );
    expect(account.positions.AAPL.stopLoss).toBe(201);
    account = processOrders(account, { AAPL: 195 }, 2).account;
    account = processOrders(account, { AAPL: 195.6 }, 3).account;
    expect(account.positions.AAPL.stopLoss).toBe(196);
  });

  it("starts a limit buy's trail from the fill price", () => {
    let account = placeLimitOrder(
      newAccount(),
      buy(10, { trail: { amount: 1, unit: "$" } }),
      190,
      1,
    );
    account = processOrders(account, { AAPL: 189 }, 2).account;
    expect(account.positions.AAPL.stopLoss).toBe(188);
  });

  it("keeps trailing when only the target changes, and becomes fixed when the stop is dragged", () => {
    const account = trailing(0.5, "$");
    const targetOnly = setExitPlan(
      account,
      "AAPL",
      { stopLoss: 199.5, takeProfit: 220 },
      200,
    );
    expect(targetOnly.positions.AAPL.trail).toEqual({ amount: 0.5, unit: "$" });
    const dragged = setExitPlan(account, "AAPL", { stopLoss: 195 }, 200);
    expect(dragged.positions.AAPL.trail).toBeUndefined();
    expect(
      processOrders(dragged, { AAPL: 210 }, 2).account.positions.AAPL,
    ).toMatchObject({ stopLoss: 195 });
  });

  it("rejects a trail of zero or one wider than the price", () => {
    expect(() =>
      placeLimitOrder(
        newAccount(),
        buy(1, { trail: { amount: 0, unit: "$" } }),
        190,
        1,
      ),
    ).toThrow("like 0.50");
    expect(() =>
      setExitPlan(
        trailing(0.5, "$"),
        "AAPL",
        { stopLoss: 199.5, trail: { amount: 0, unit: "$" } },
        200,
      ),
    ).toThrow("like 0.50");
    expect(() =>
      setExitPlan(
        trailing(0.5, "$"),
        "AAPL",
        { stopLoss: 199.5, trail: { amount: 60, unit: "%" } },
        200,
      ),
    ).toThrow("under 50%");
  });
});

describe("bracket orders", () => {
  const bracket = () =>
    placeLimitOrder(
      newAccount(),
      buy(10, { stopLoss: 185, takeProfit: 210 }),
      190,
      1,
    );

  it("describes a limit order's exits", () => {
    expect(bracketText(bracket().orders[0])).toBe(
      "Stop $185.00 · Target $210.00",
    );
    expect(bracketText({ trail: { amount: 2, unit: "%" } })).toBe("Trail 2%");
    expect(bracketText({})).toBeNull();
  });

  it("sets both exits when it fills and says so", () => {
    const { account, events } = processOrders(bracket(), { AAPL: 189 }, 2);
    expect(account.positions.AAPL).toMatchObject({
      stopLoss: 185,
      takeProfit: 210,
    });
    expect(events[0].message).toContain(
      "Bracket set: stop $185.00 · target $210.00.",
    );
  });

  it("cancels the target when the stop is hit, and the stop when the target is", () => {
    const filled = processOrders(bracket(), { AAPL: 189 }, 2).account;
    const stopped = processOrders(filled, { AAPL: 184 }, 3);
    expect(stopped.account.positions.AAPL).toBeUndefined();
    expect(stopped.events[0].message).toContain("Your target is cancelled.");
    const won = processOrders(filled, { AAPL: 211 }, 3);
    expect(won.account.positions.AAPL).toBeUndefined();
    expect(won.events[0].message).toContain("Your stop is cancelled.");
  });

  it("doesn't call a plain limit order a bracket", () => {
    const plain = placeLimitOrder(newAccount(), buy(10), 190, 1);
    const { events } = processOrders(plain, { AAPL: 189 }, 2);
    expect(events[0].message).not.toContain("Bracket");
  });
});
