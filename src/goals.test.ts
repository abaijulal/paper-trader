import { describe, expect, it } from "vitest";
import type { DailyPlan } from "./dailyPlan";
import {
  type Goal,
  goalProblem,
  goalProgress,
  goalLine,
  goalsHeading,
  loadGoals,
  previousGoals,
  tradingDays,
} from "./goals";
import { type Account, newAccount, placeMarketOrder } from "./portfolio";

/** A New York wall time in November 2026 (EST, UTC−5). */
const ny = (day: number, hour = 10) => Date.UTC(2026, 10, day, hour + 5);
const NOW = ny(22, 12); // Sunday Nov 22: 15 of 20 trading days over.

/** Buys 10 at $100 and sells at `exit` on `day`. */
function roundTrip(
  account: Account,
  symbol: string,
  exit: number,
  day: number,
  stopLoss?: number,
) {
  const bought = placeMarketOrder(
    account,
    { symbol, side: "buy", quantity: 10, stopLoss },
    100,
    ny(day),
  );
  return placeMarketOrder(
    bought,
    { symbol, side: "sell", quantity: 10 },
    exit,
    ny(day, 11),
  );
}

const goal = (kind: Goal["kind"], target = 0): Goal => ({
  id: kind,
  kind,
  target,
});

const progress = (
  g: Goal,
  account: Account,
  plans: DailyPlan[] = [],
  now = NOW,
) => goalProgress(g, account.trades, plans, "2026-11", now);

describe("monthly goals", () => {
  it("counts trading days, skipping weekends and Thanksgiving", () => {
    expect(tradingDays("2026-11", "2026-11-22")).toEqual({
      total: 20,
      left: 5,
    });
  });

  it("tracks a P&L goal against an even pace", () => {
    // +$400 by the 22nd is past 75% of $500: on track.
    let account = roundTrip(newAccount(), "AAPL", 140, 10, 95);
    const ahead = progress(goal("pnl", 500), account);
    expect(ahead).toMatchObject({
      status: "on-track",
      value: "+$400.00",
      fraction: 0.8,
      pace: 0.75,
    });
    expect(ahead.detail).toMatch(/^About \+\$20\.00 a trading day/);

    account = roundTrip(newAccount(), "AAPL", 93.1, 10, 90);
    expect(progress(goal("pnl", 500), account)).toMatchObject({
      status: "behind",
      value: "−$69.00",
      fraction: 0,
    });
    account = roundTrip(account, "MSFT", 160, 11, 90);
    expect(progress(goal("pnl", 500), account).status).toBe("hit");
  });

  it("is final once the month is over", () => {
    const account = roundTrip(newAccount(), "AAPL", 120, 10, 95);
    const december = Date.UTC(2026, 11, 2, 15);
    expect(progress(goal("pnl", 500), account, [], december)).toMatchObject({
      status: "missed",
      pace: null,
      detail: "",
    });
  });

  it("waits for enough trades before a win rate counts", () => {
    let account = newAccount();
    for (const [i, exit] of [110, 110, 90].entries()) {
      account = roundTrip(account, "AAPL", exit, 10 + i, 80);
    }
    expect(progress(goal("winRate", 50), account)).toMatchObject({
      status: "close",
      value: "67% · 3 of 10 trades so far",
    });
    expect(progress(goal("winRate", 50), newAccount()).status).toBe("waiting");
  });

  it("misses the stop goal on the first trade without one", () => {
    let account = roundTrip(newAccount(), "AAPL", 101, 10, 95);
    expect(progress(goal("stops"), account)).toMatchObject({
      status: "on-track",
      value: "1 of 1 with a stop",
    });
    account = roundTrip(account, "MSFT", 101, 11);
    expect(progress(goal("stops"), account)).toMatchObject({
      status: "missed",
      value: "1 of 2 with a stop",
      detail: "1 trade opened without a stop this month.",
    });
  });

  it("counts plan days and knows when too few days are left", () => {
    const account = roundTrip(newAccount(), "AAPL", 101, 10, 95);
    const plans: DailyPlan[] = [
      {
        date: "2026-11-10",
        symbols: ["AAPL"],
        setup: "",
        maxTrades: null,
        maxLoss: null,
        requireStop: false,
        note: "",
      },
    ];
    expect(progress(goal("planDays", 3), account, plans)).toMatchObject({
      status: "behind",
      value: "1 of 3 days",
    });
    expect(progress(goal("planDays", 10), account, plans).status).toBe(
      "missed",
    );
  });

  it("watches the biggest loss on one trade", () => {
    let account = roundTrip(newAccount(), "AAPL", 92, 10, 90);
    expect(progress(goal("maxLoss", 100), account)).toMatchObject({
      status: "close",
      value: "Biggest loss $80.00",
    });
    account = roundTrip(account, "MSFT", 85, 11, 80);
    expect(progress(goal("maxLoss", 100), account).status).toBe("missed");
  });

  it("checks a new goal", () => {
    expect(goalProblem("pnl", 500, [])).toBeNull();
    expect(goalProblem("pnl", -5, [])).toBe("Enter a number above 0.");
    expect(goalProblem("winRate", 150, [])).toMatch(/percent/);
    expect(goalProblem("planDays", 2.5, [])).toMatch(/whole number/);
    expect(goalProblem("pnl", 100, [goal("pnl", 500)])).toMatch(/already/);
    expect(
      goalProblem("stops", NaN, [
        goal("pnl", 1),
        goal("winRate", 50),
        goal("maxLoss", 9),
      ]),
    ).toMatch(/up to 3/);
  });

  it("sums up the month and finds last month's goals to copy", () => {
    const account = roundTrip(newAccount(), "AAPL", 101, 10, 95);
    const december = Date.UTC(2026, 11, 2, 15);
    const list = [goal("stops"), goal("pnl", 500)].map((g) =>
      progress(g, account, [], december),
    );
    expect(list.map(goalLine)).toEqual([
      "✓ A stop on every stock trade: 1 of 1 with a stop",
      "✗ Make +$500.00 realized: +$10.00",
    ]);
    expect(goalLine(progress(goal("pnl", 10), account))).toBe(
      "✓ Make +$10.00 realized: +$10.00",
    );
    expect(goalLine(progress(goal("pnl", 12), account))).toBe(
      "○ Make +$12.00 realized: +$10.00 (on track)",
    );
    expect(
      previousGoals({ "2026-10": [goal("pnl", 1)], "2026-11": [] }, "2026-12"),
    ).toEqual({ month: "2026-10", goals: [goal("pnl", 1)] });
    expect(previousGoals({}, "2026-12")).toBeNull();
    expect(goalsHeading("2026-11")).toBe("November goals");
  });

  it("loads saved goals and drops damaged ones", () => {
    const storage = {
      getItem: () =>
        JSON.stringify({
          "2026-11": [goal("pnl", 500), { id: "x", kind: "nope", target: 1 }],
          junk: [goal("stops")],
        }),
    };
    expect(loadGoals(storage, "k")).toEqual({ "2026-11": [goal("pnl", 500)] });
    expect(loadGoals({ getItem: () => "{bad" }, "k")).toEqual({});
  });
});
