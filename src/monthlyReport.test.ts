import { describe, expect, it } from "vitest";
import type { DailyPlan } from "./dailyPlan";
import { monthlyReport, monthName, reportMonths } from "./monthlyReport";
import {
  type Account,
  newAccount,
  placeMarketOrder,
  setTradeJournal,
} from "./portfolio";

/** 10 AM New York on a day of 2026 (EST in Oct's end and Nov, UTC−5 or −4). */
const at = (month: number, day: number) => Date.UTC(2026, month - 1, day, 15);

/** Buys 10 at $100 on one day and sells at `exit` on another. */
function roundTrip(
  account: Account,
  symbol: string,
  setup: string | undefined,
  exit: number,
  opened: number,
  closed: number,
) {
  const bought = placeMarketOrder(
    account,
    { symbol, side: "buy", quantity: 10, setup },
    100,
    opened,
  );
  return placeMarketOrder(
    bought,
    { symbol, side: "sell", quantity: 10 },
    exit,
    closed,
  );
}

function sample() {
  // Opened in October, closed in November: counts in November.
  let account = roundTrip(
    newAccount(),
    "AAPL",
    "Breakout",
    104,
    at(10, 30),
    at(11, 2),
  );
  account = roundTrip(account, "TSLA", "Breakout", 97, at(11, 5), at(11, 5));
  account = roundTrip(
    account,
    "MSFT",
    "Pullback / dip buy",
    101,
    at(11, 9),
    at(11, 10),
  );
  // A December trade, which November leaves out.
  account = roundTrip(account, "NVDA", undefined, 110, at(12, 1), at(12, 1));
  const tslaSell = account.trades.find(
    (t) => t.symbol === "TSLA" && t.side === "sell",
  )!;
  return setTradeJournal(account, tslaSell.id, "", ["chased"]).trades;
}

const plan = (date: string, symbols: string[]): DailyPlan => ({
  date,
  symbols,
  setup: "",
  maxTrades: null,
  maxLoss: null,
  requireStop: false,
  note: "",
});

describe("monthly report", () => {
  it("counts the trades closed in the month and their results", () => {
    const report = monthlyReport(sample(), [], "2026-11");
    expect(report).toMatchObject({
      tradesPlaced: 5,
      closed: 3,
      wins: 2,
      totalPnl: 40 - 30 + 10,
    });
    expect(report.winRate).toBeCloseTo(2 / 3, 10);
    expect(report.best?.symbol).toBe("AAPL");
    expect(report.worst?.symbol).toBe("TSLA");
  });

  it("ranks setups and lists the costliest mistakes", () => {
    const report = monthlyReport(sample(), [], "2026-11");
    expect(report.setups.map((group) => [group.name, group.pnl])).toEqual([
      ["Breakout", 10],
      ["Pullback / dip buy", 10],
    ]);
    expect(report.mistakes).toEqual([
      { id: "chased", name: "Chased the entry", trades: 1, pnl: -30 },
    ]);
  });

  it("counts planned days kept, broken, and without trades", () => {
    const plans = [
      plan("2026-11-05", ["TSLA"]), // traded TSLA: kept
      plan("2026-11-09", ["AAPL"]), // traded MSFT: broken
      plan("2026-11-12", ["SPY"]), // no trades
      plan("2026-12-01", ["NVDA"]), // another month
    ];
    expect(monthlyReport(sample(), plans, "2026-11").plans).toEqual({
      kept: 1,
      broken: 1,
      idle: 1,
    });
  });

  it("is empty for a month with nothing in it", () => {
    expect(monthlyReport(sample(), [], "2026-09")).toMatchObject({
      tradesPlaced: 0,
      closed: 0,
      winRate: null,
      best: null,
      worst: null,
      mistakes: [],
    });
  });

  it("lists months with trades or plans, newest first", () => {
    expect(reportMonths(sample(), [plan("2026-08-03", [])], "2026-11")).toEqual(
      ["2026-12", "2026-11", "2026-10", "2026-08"],
    );
    expect(monthName("2026-11")).toBe("November 2026");
  });
});
