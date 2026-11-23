import { describe, expect, it } from "vitest";
import {
  closingSetups,
  matchesReview,
  type ReviewFilter,
  setupsUsed,
} from "./logFilters";
import {
  type Account,
  newAccount,
  type Order,
  placeMarketOrder,
  setTradeJournal,
} from "./portfolio";

/** Buys 10 of `symbol` tagged `setup`, then sells them. */
function roundTrip(
  account: Account,
  symbol: string,
  setup: string | undefined,
  time: number,
) {
  const buy: Order = { symbol, side: "buy", quantity: 10, setup };
  const bought = placeMarketOrder(account, buy, 100, time);
  return placeMarketOrder(
    bought,
    { symbol, side: "sell", quantity: 10 },
    99,
    time + 1,
  );
}

/** AAPL as a breakout (sell tagged "chased"), TSLA as a pullback, MSFT untagged. */
function sampleTrades() {
  let account = roundTrip(newAccount(), "AAPL", "Breakout", 1);
  account = roundTrip(account, "TSLA", "Pullback / dip buy", 10);
  account = roundTrip(account, "MSFT", undefined, 20);
  const aaplSell = account.trades.find(
    (t) => t.symbol === "AAPL" && t.side === "sell",
  )!;
  return setTradeJournal(account, aaplSell.id, "", ["chased"]).trades;
}

const shown = (filter: Partial<ReviewFilter>) => {
  const trades = sampleTrades();
  const setups = closingSetups(trades);
  return trades
    .filter((trade) =>
      matchesReview(trade, { setup: "all", mistake: "all", ...filter }, setups),
    )
    .map((trade) => `${trade.side} ${trade.symbol}`)
    .reverse();
};

describe("Log filters", () => {
  it("shows everything with both filters on All", () => {
    expect(shown({})).toHaveLength(6);
  });

  it("keeps both halves of a trade for a setup", () => {
    expect(shown({ setup: "Breakout" })).toEqual(["buy AAPL", "sell AAPL"]);
  });

  it("finds trades with no setup tagged", () => {
    expect(shown({ setup: "none" })).toEqual(["buy MSFT", "sell MSFT"]);
  });

  it("finds trades tagged with a mistake, or any mistake", () => {
    expect(shown({ mistake: "chased" })).toEqual(["sell AAPL"]);
    expect(shown({ mistake: "any" })).toEqual(["sell AAPL"]);
    expect(shown({ mistake: "revenge" })).toEqual([]);
  });

  it("combines the two filters", () => {
    expect(shown({ setup: "Pullback / dip buy", mistake: "any" })).toEqual([]);
    expect(shown({ setup: "Breakout", mistake: "chased" })).toEqual([
      "sell AAPL",
    ]);
  });

  it("lists the setups used, for the menu", () => {
    expect(setupsUsed(sampleTrades())).toEqual([
      "Breakout",
      "Pullback / dip buy",
    ]);
  });
});
