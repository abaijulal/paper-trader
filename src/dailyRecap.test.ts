import { describe, expect, it } from "vitest";
import type { DailyPlan } from "./dailyPlan";
import { dailyRecap, hideRecap, recapHidden } from "./dailyRecap";
import {
  type Account,
  newAccount,
  placeMarketOrder,
  setTradeJournal,
} from "./portfolio";

/** A New York wall time in November 2026 (EST, UTC−5). */
const ny = (day: number, hour: number, minute = 0) =>
  Date.UTC(2026, 10, day, hour + 5, minute);

/** Buys 10 shares at $100 and sells at `exit`, both at `time`. */
function roundTrip(
  account: Account,
  symbol: string,
  exit: number,
  time: number,
  stopLoss?: number,
) {
  const bought = placeMarketOrder(
    account,
    { symbol, side: "buy", quantity: 10, stopLoss },
    100,
    time,
  );
  return placeMarketOrder(
    bought,
    { symbol, side: "sell", quantity: 10 },
    exit,
    time + 60_000,
  );
}

const plan = (fields: Partial<DailyPlan>): DailyPlan => ({
  date: "2026-11-20",
  symbols: [],
  setup: "",
  maxTrades: null,
  maxLoss: null,
  requireStop: false,
  note: "",
  ...fields,
});

describe("daily recap", () => {
  it("is empty on a day without trades", () => {
    const account = roundTrip(newAccount(), "AAPL", 101, ny(19, 10), 95);
    expect(dailyRecap(account.trades, null, ny(20, 17))).toBeNull();
  });

  it("sums up the day and compares it with an average day", () => {
    // Thursday: +$20. Friday: +$40 and −$10.
    let account = roundTrip(newAccount(), "AAPL", 102, ny(19, 10), 95);
    account = roundTrip(account, "MSFT", 104, ny(20, 10), 95);
    account = roundTrip(account, "TSLA", 99, ny(20, 11), 95);
    const recap = dailyRecap(account.trades, null, ny(20, 17))!;
    expect(recap).toMatchObject({
      date: "2026-11-20",
      final: true,
      trades: 4,
      closed: 2,
      wins: 1,
      pnl: 30,
      vsAverage: 10,
      plan: null,
    });
    expect(recap.best?.symbol).toBe("MSFT");
    expect(recap.worst?.symbol).toBe("TSLA");
    expect(recap.focus).toBe("A good day: 1 win. Trade the same way tomorrow.");
  });

  it("says 'so far' while the market is open", () => {
    const account = roundTrip(newAccount(), "AAPL", 102, ny(20, 10), 95);
    expect(dailyRecap(account.trades, null, ny(20, 11))?.final).toBe(false);
  });

  it("puts a broken plan rule first", () => {
    let account = roundTrip(newAccount(), "AAPL", 102, ny(20, 10));
    account = roundTrip(account, "TSLA", 98, ny(20, 11));
    const recap = dailyRecap(
      account.trades,
      plan({ symbols: ["AAPL"] }),
      ny(20, 17),
    )!;
    expect(recap.plan).toEqual({ kept: false, text: "✗ 1 rule broken" });
    expect(recap.focus).toBe(
      `Keep your plan's rule "Only trade AAPL". Off the plan: TSLA.`,
    );
  });

  it("then trades without a stop", () => {
    const account = roundTrip(newAccount(), "AAPL", 102, ny(20, 10));
    const recap = dailyRecap(
      account.trades,
      plan({ maxTrades: 3 }),
      ny(20, 17),
    )!;
    expect(recap.plan).toEqual({ kept: true, text: "✓ Every rule kept" });
    expect(recap.focus).toMatch(/^1 of 1 stock trade closed without a stop/);
  });

  it("then a losing streak, then a loss bigger than the average win", () => {
    let streak = roundTrip(newAccount(), "AAPL", 102, ny(20, 9, 40), 95);
    for (const [i, symbol] of ["MSFT", "TSLA", "NVDA"].entries()) {
      streak = roundTrip(streak, symbol, 99, ny(20, 10 + i), 95);
    }
    expect(dailyRecap(streak.trades, null, ny(20, 17))?.focus).toMatch(
      /^You lost the last 3 trades in a row/,
    );

    let big = roundTrip(newAccount(), "TSLA", 97, ny(20, 10), 95);
    big = roundTrip(big, "AAPL", 101, ny(20, 11), 95);
    expect(dailyRecap(big.trades, null, ny(20, 17))?.focus).toBe(
      "Your worst loss (−$30.00) was bigger than your average win (+$10.00). Cut losers sooner, or let winners run longer.",
    );
  });

  it("counts the mistakes ticked on the day's trades", () => {
    let account = roundTrip(newAccount(), "AAPL", 101, ny(20, 10), 95);
    account = roundTrip(account, "MSFT", 101, ny(20, 11), 95);
    for (const sell of account.trades.filter((t) => t.side === "sell")) {
      account = setTradeJournal(account, sell.id, "", ["chased"]);
    }
    const recap = dailyRecap(account.trades, null, ny(20, 17))!;
    expect(recap.mistakes).toEqual([{ name: "Chased the entry", count: 2 }]);
    expect(recap.focus).toBe(
      `You ticked "Chased the entry" 2 times. Look for it before your first trade tomorrow.`,
    );
  });

  it("remembers the day it was hidden", () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
    };
    expect(recapHidden(storage, "2026-11-20")).toBe(false);
    hideRecap(storage, "2026-11-20");
    expect(recapHidden(storage, "2026-11-20")).toBe(true);
    expect(recapHidden(storage, "2026-11-23")).toBe(false);
  });
});
