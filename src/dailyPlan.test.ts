import { describe, expect, it } from "vitest";
import {
  clearPlan,
  type DailyPlan,
  loadPlan,
  marketDay,
  parseSymbols,
  planHistory,
  planStreak,
  previousPlan,
  savePlan,
  scorePlan,
  scoreSummary,
} from "./dailyPlan";
import { newAccount, type Order, placeMarketOrder } from "./portfolio";

// 10:00 AM in New York on Mon Nov 16 2026 (Eastern Standard Time, UTC-5).
const MORNING = Date.UTC(2026, 10, 16, 15, 0);
const DAY = "2026-11-16";

const plan = (rules: Partial<DailyPlan>): DailyPlan => ({
  date: DAY,
  symbols: [],
  setup: "",
  maxTrades: null,
  maxLoss: null,
  requireStop: false,
  note: "",
  ...rules,
});

/** Runs orders one minute apart, each as [order, price]. */
function trades(orders: [Order, number][], start = MORNING) {
  return orders.reduce(
    (account, [order, price], index) =>
      placeMarketOrder(account, order, price, start + index * 60_000),
    newAccount(),
  ).trades;
}

const buy = (symbol: string, extra: Partial<Order> = {}): Order => ({
  symbol,
  side: "buy",
  quantity: 10,
  ...extra,
});
const sell = (symbol: string): Order => ({
  symbol,
  side: "sell",
  quantity: 10,
});

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("daily plan", () => {
  it("reads the market day in New York, not UTC", () => {
    // 8 PM in New York on Nov 16 is already Nov 17 in UTC.
    expect(marketDay(Date.UTC(2026, 10, 17, 1, 0))).toBe(DAY);
  });

  it("reads a typed list of tickers", () => {
    expect(parseSymbols(" aapl, tsla  nvda,AAPL, 123 ")).toEqual([
      "AAPL",
      "TSLA",
      "NVDA",
    ]);
  });

  it("waits to grade until there's a trade", () => {
    const score = scorePlan(
      plan({ symbols: ["AAPL"], requireStop: true, maxLoss: 50 }),
      [],
    );
    expect(score.rules.map((rule) => rule.status)).toEqual([
      "waiting",
      "waiting",
      "waiting",
    ]);
    expect(scoreSummary(score)).toBe("Plan set. It's graded as you trade.");
  });

  it("keeps every rule on a day that followed the plan", () => {
    const score = scorePlan(
      plan({
        symbols: ["AAPL"],
        setup: "Breakout",
        requireStop: true,
        maxTrades: 2,
        maxLoss: 50,
      }),
      trades([
        [buy("AAPL", { setup: "Breakout", stopLoss: 98 }), 100],
        [sell("AAPL"), 103],
      ]),
    );
    expect(score).toMatchObject({ kept: 5, broken: 0, opened: 1 });
    expect(scoreSummary(score)).toBe("On plan: 5 of 5 rules kept so far.");
  });

  it("names the stock that broke a rule", () => {
    const score = scorePlan(
      plan({ symbols: ["AAPL"], requireStop: true }),
      trades([
        [buy("AAPL", { stopLoss: 98 }), 100],
        [buy("TSLA"), 200],
      ]),
    );
    expect(score.rules).toEqual([
      {
        name: "Only trade AAPL",
        status: "broken",
        detail: "Off the plan: TSLA.",
      },
      {
        name: "Every stock trade has a stop loss",
        status: "broken",
        detail: "Opened without a stop: TSLA.",
      },
    ]);
    expect(scoreSummary(score)).toBe("0 of 2 rules kept, 2 broken.");
  });

  it("counts trades opened, not the sells that close them", () => {
    const score = scorePlan(
      plan({ maxTrades: 1 }),
      trades([
        [buy("AAPL"), 100],
        [sell("AAPL"), 101],
      ]),
    );
    expect(score.rules[0]).toMatchObject({
      status: "kept",
      detail: "1 trade opened so far.",
    });
    const tooMany = scorePlan(
      plan({ maxTrades: 1 }),
      trades([
        [buy("AAPL"), 100],
        [buy("MSFT"), 100],
      ]),
    );
    expect(tooMany.rules[0].status).toBe("broken");
  });

  it("breaks the loss rule only past the limit", () => {
    const lost = (exit: number) =>
      scorePlan(
        plan({ maxLoss: 50 }),
        trades([
          [buy("AAPL"), 100],
          [sell("AAPL"), exit],
        ]),
      ).rules[0];
    expect(lost(95)).toMatchObject({
      status: "kept",
      detail: "Biggest loss: $50.00.",
    });
    expect(lost(94)).toMatchObject({
      status: "broken",
      detail: "Biggest loss: $60.00.",
    });
  });

  it("ignores trades from another day", () => {
    const yesterday = trades([[buy("TSLA"), 200]], MORNING - 86_400_000);
    const score = scorePlan(plan({ symbols: ["AAPL"] }), yesterday);
    expect(score.rules[0].status).toBe("waiting");
  });

  it("saves a plan per day and finds the one before", () => {
    const storage = memoryStorage();
    savePlan(storage, plan({ date: "2026-11-13", maxTrades: 3 }));
    savePlan(storage, plan({ maxTrades: 2 }));
    expect(loadPlan(storage, DAY)?.maxTrades).toBe(2);
    expect(previousPlan(storage, DAY)?.date).toBe("2026-11-13");
    expect(previousPlan(storage, "2026-11-13")).toBeNull();
    clearPlan(storage, DAY);
    expect(loadPlan(storage, DAY)).toBeNull();
    expect(loadPlan(storage, "2026-11-13")?.maxTrades).toBe(3);
  });

  it("treats a damaged save as no plan", () => {
    const storage = memoryStorage();
    storage.setItem("paper-daily-plan-v1", "[broken");
    expect(loadPlan(storage, DAY)).toBeNull();
  });
});

describe("plan history and streak", () => {
  const day = (date: string, rules: Partial<DailyPlan>) =>
    plan({ date, ...rules });
  // Trades at 10 AM New York on each day: AAPL with a stop, except Nov 13.
  const at = (date: string) => Date.parse(`${date}T15:00:00Z`);
  function week() {
    let account = newAccount();
    const buy = (date: string, symbol: string, stop?: number) => {
      account = placeMarketOrder(
        account,
        { symbol, side: "buy", quantity: 1, stopLoss: stop },
        100,
        at(date),
      );
    };
    buy("2026-11-10", "AAPL", 95);
    buy("2026-11-11", "AAPL", 95);
    buy("2026-11-13", "TSLA");
    buy("2026-11-16", "AAPL", 95);
    buy("2026-11-17", "AAPL", 95);
    return account.trades;
  }
  const rules = { symbols: ["AAPL"], requireStop: true };
  const plans = [
    day("2026-11-10", rules),
    day("2026-11-11", rules),
    day("2026-11-12", rules), // no trades that day
    day("2026-11-13", rules), // TSLA without a stop: broken
    day("2026-11-16", rules),
    day("2026-11-17", rules),
  ];

  it("marks each planned day kept, broken, or idle", () => {
    expect(
      planHistory(plans, week(), "2026-11-17").map((d) => [d.date, d.mark]),
    ).toEqual([
      ["2026-11-10", "kept"],
      ["2026-11-11", "kept"],
      ["2026-11-12", "idle"],
      ["2026-11-13", "broken"],
      ["2026-11-16", "kept"],
      ["2026-11-17", "kept"],
    ]);
  });

  it("counts kept days back to the last broken one, skipping idle days", () => {
    expect(planStreak(planHistory(plans, week(), "2026-11-17"))).toBe(2);
    // Before the broken day, the idle Nov 12 doesn't end the streak.
    expect(planStreak(planHistory(plans, week(), "2026-11-12"))).toBe(2);
  });

  it("only looks back two weeks", () => {
    // 14 days back from Nov 29 reaches Nov 16; from Nov 30 only Nov 17.
    expect(planHistory(plans, week(), "2026-11-29")).toHaveLength(2);
    expect(planHistory(plans, week(), "2026-11-30")).toHaveLength(1);
    expect(planHistory(plans, week(), "2026-12-15")).toEqual([]);
  });
});
