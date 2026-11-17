import { describe, expect, it } from "vitest";
import {
  type Account,
  newAccount,
  type OptionContract,
  placeOptionOrder,
} from "./portfolio";
import {
  activeGroups,
  addGroup,
  closeGroup,
  type GroupLeg,
  groupCost,
  groupedQuantities,
  groupPnl,
  rollGroup,
  type StrategyGroup,
} from "./strategyGroups";

// Fri Nov 20 and Fri Nov 27 2026, midnight UTC.
const NOV_20 = Date.UTC(2026, 10, 20) / 1000;
const NOV_27 = Date.UTC(2026, 10, 27) / 1000;

const contract = (
  type: "call" | "put",
  strike: number,
  expiration = NOV_20,
): OptionContract => ({
  contractSymbol: `AAPL${expiration === NOV_20 ? "261120" : "261127"}${type === "call" ? "C" : "P"}${String(strike * 1000).padStart(8, "0")}`,
  type,
  strike,
  expiration,
});

/** A bull call spread: buy the 350 call at $5, sell the 360 call at $2, 2 of each. */
function placedSpread(): { account: Account; group: StrategyGroup } {
  const bought = contract("call", 350);
  const sold = contract("call", 360);
  let account = placeOptionOrder(
    newAccount(),
    { underlying: "AAPL", contract: bought, side: "buy", quantity: 2 },
    5,
    1,
  );
  account = placeOptionOrder(
    account,
    { underlying: "AAPL", contract: sold, side: "sell", quantity: 2 },
    2,
    1,
  );
  const group: StrategyGroup = {
    id: "g1",
    name: "Bull call spread",
    underlying: "AAPL",
    expiration: NOV_20,
    legs: [
      { kind: "call", contract: bought, quantity: 2, price: 5 },
      { kind: "call", contract: sold, quantity: -2, price: 2 },
    ],
    openedAt: 1,
  };
  return { account: addGroup(account, group), group };
}

/** Buys at $1 over the leg's fill price and sells at $1 under, so each side is easy to tell apart. */
const pricer = (leg: GroupLeg, side: "buy" | "sell") =>
  side === "buy" ? leg.price + 1 : leg.price - 1;

describe("strategy groups", () => {
  it("shows a placed spread as one group with its cost", () => {
    const { account, group } = placedSpread();
    expect(activeGroups(account)).toEqual([group]);
    // Paid $5 × 200 and collected $2 × 200.
    expect(groupCost(group)).toBe(600);
  });

  it("adds up the legs' profit at their marks", () => {
    const { group } = placedSpread();
    const prices = {
      AAPL261120C00350000: 7,
      AAPL261120C00360000: 3,
    };
    // Long +$2 × 200, short −$1 × 200.
    expect(groupPnl(group, prices)).toBe(200);
    expect(groupPnl(group, {})).toBe(0);
  });

  it("knows which contracts belong to a group", () => {
    const { account } = placedSpread();
    expect(groupedQuantities(account)).toEqual({
      AAPL261120C00350000: 2,
      AAPL261120C00360000: -2,
    });
  });

  it("breaks up when a leg is closed by hand", () => {
    const { account, group } = placedSpread();
    const sold = placeOptionOrder(
      account,
      {
        underlying: "AAPL",
        contract: group.legs[0].contract!,
        side: "sell",
        quantity: 1,
      },
      6,
      2,
    );
    expect(activeGroups(sold)).toEqual([]);
    expect(groupedQuantities(sold)).toEqual({});
  });

  it("closes every leg at once and forgets the group", () => {
    const { account, group } = placedSpread();
    const closed = closeGroup(account, group, pricer, 2);
    expect(closed.options).toEqual({});
    expect(closed.strategies).toEqual([]);
    // Bought back the short at $3 first, then sold the long at $4.
    expect(closed.trades.slice(0, 2).map((t) => [t.side, t.price])).toEqual([
      ["sell", 4],
      ["buy", 3],
    ]);
    // Paid 1000, collected 400, paid 600 to buy back, got 800 for the long.
    expect(closed.cash).toBe(100_000 - 1000 + 400 - 600 + 800);
  });

  it("changes nothing if one leg can't be closed", () => {
    const { account, group } = placedSpread();
    const noPrice = (leg: GroupLeg) => (leg.quantity < 0 ? 0 : 4);
    expect(() => closeGroup(account, group, noPrice, 2)).toThrow(
      "No live price yet",
    );
    expect(activeGroups(account)).toEqual([group]);
  });

  it("rolls the same strikes out to the next expiration", () => {
    const { account, group } = placedSpread();
    const { account: rolled, group: next } = rollGroup(
      account,
      group,
      pricer,
      (leg) => ({
        contract: contract(leg.contract!.type, leg.contract!.strike, NOV_27),
        price: leg.quantity > 0 ? 6 : 2.5,
      }),
      3,
    );
    expect(Object.keys(rolled.options).sort()).toEqual([
      "AAPL261127C00350000",
      "AAPL261127C00360000",
    ]);
    expect(rolled.options.AAPL261127C00360000.quantity).toBe(-2);
    expect(activeGroups(rolled)).toEqual([next]);
    expect(next).toMatchObject({
      name: "Bull call spread",
      expiration: NOV_27,
    });
    expect(next.legs.map((leg) => leg.price)).toEqual([6, 2.5]);
  });

  it("refuses to close a group that has already broken up", () => {
    const { account, group } = placedSpread();
    const closed = closeGroup(account, group, pricer, 2);
    expect(() => closeGroup(closed, group, pricer, 3)).toThrow(
      "Some of this strategy's legs are already closed.",
    );
  });
});
