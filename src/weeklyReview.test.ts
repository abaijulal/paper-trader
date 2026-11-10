import { describe, expect, it } from "vitest";
import type { Trade } from "./portfolio";
import { dismiss, wasDismissed, weekLabel, weeklyReview } from "./weeklyReview";

/** Noon in New York on a November 2026 day (EST, UTC−5). */
const nov = (day: number, minute = 0) => Date.UTC(2026, 10, day, 17, minute);
/** Monday Nov 9: last week is Nov 2 – Nov 8. */
const MONDAY = nov(9);

let nextId = 0;
function trade(
  time: number,
  side: "buy" | "sell",
  price: number,
  extra: Partial<Trade> = {},
): Trade {
  return {
    id: String(nextId++),
    time,
    symbol: "SPY",
    side,
    quantity: 10,
    price,
    ...extra,
  };
}

/** Given oldest first, stored newest first like the app. */
const history = (...oldestFirst: Trade[]) => [...oldestFirst].reverse();

describe("weekly review", () => {
  it("is empty when last week had no trades", () => {
    expect(weeklyReview([], MONDAY)).toBeNull();
    // A trade this week doesn't count toward last week.
    expect(weeklyReview([trade(nov(9), "buy", 500)], MONDAY)).toBeNull();
  });

  it("sums up last week with its best and worst trade", () => {
    const trades = history(
      trade(nov(2), "buy", 500, { stopLoss: 495 }),
      trade(nov(2, 30), "sell", 520, { realizedPnl: 200 }),
      trade(nov(3), "buy", 500, { symbol: "QQQ", stopLoss: 495 }),
      trade(nov(3, 30), "sell", 495, { symbol: "QQQ", realizedPnl: -50 }),
      trade(nov(9), "buy", 500), // this week: left out
    );
    const review = weeklyReview(trades, MONDAY)!;
    expect(review).toMatchObject({
      weekStart: "2026-11-02",
      trades: 4,
      closed: 2,
      pnl: 150,
      winRate: 0.5,
      overall: "A",
      slipped: [],
    });
    expect(review.best?.symbol).toBe("SPY");
    expect(review.worst?.symbol).toBe("QQQ");
    expect(review.focus).toContain("Keep the same rules");
  });

  it("lists habits that slipped and what to work on", () => {
    const trades = history(
      trade(nov(4), "buy", 500),
      trade(nov(4, 10), "sell", 490, { realizedPnl: -100 }),
      trade(nov(4, 11), "buy", 500),
    );
    const review = weeklyReview(trades, MONDAY)!;
    expect(review.best).toBeNull();
    expect(review.slipped[0]).toMatch(/^Stop losses \(F\): 0 of 2/);
    expect(review.focus).toContain("stop loss");
  });

  it("doesn't count a break-even trade as a win", () => {
    const trades = history(
      trade(nov(2), "buy", 500, { stopLoss: 495 }),
      trade(nov(2, 30), "sell", 520, { realizedPnl: 200 }),
      trade(nov(3), "buy", 500, { symbol: "QQQ", stopLoss: 495 }),
      trade(nov(3, 30), "sell", 500, { symbol: "QQQ", realizedPnl: 0 }),
      trade(nov(4), "buy", 500, { symbol: "IWM", stopLoss: 495 }),
      trade(nov(4, 30), "sell", 495, { symbol: "IWM", realizedPnl: -50 }),
    );
    expect(weeklyReview(trades, MONDAY)?.winRate).toBeCloseTo(1 / 3);
  });

  /** A week whose only weak spot is winners vs losers: one win, then one loss. */
  const winThenLoss = (win: number, loss: number) =>
    history(
      trade(nov(2), "buy", 500, { stopLoss: 495 }),
      trade(nov(2, 30), "sell", 515, { realizedPnl: win }),
      trade(nov(3), "buy", 500, { symbol: "QQQ", stopLoss: 495 }),
      trade(nov(3, 30), "sell", 490, { symbol: "QQQ", realizedPnl: -loss }),
    );

  it("doesn't call a B habit slipped", () => {
    // Average win 1.5× the average loss is a B.
    expect(weeklyReview(winThenLoss(150, 100), MONDAY)?.slipped).toEqual([]);
  });

  it("calls a C habit slipped", () => {
    // Average win equal to the average loss is a C.
    const { slipped } = weeklyReview(winThenLoss(100, 100), MONDAY)!;
    expect(slipped).toHaveLength(1);
    expect(slipped[0]).toMatch(/^Winners vs losers \(C\)/);
  });

  it("remembers when the card was closed for a week", () => {
    const saved: Record<string, string> = {};
    const storage = {
      getItem: (key: string) => saved[key] ?? null,
      setItem: (key: string, value: string) => {
        saved[key] = value;
      },
    };
    expect(wasDismissed(storage, "2026-11-02")).toBe(false);
    dismiss(storage, "2026-11-02");
    expect(wasDismissed(storage, "2026-11-02")).toBe(true);
    expect(wasDismissed(storage, "2026-11-09")).toBe(false);
  });

  it("names the week", () => {
    expect(weekLabel("2026-11-02")).toBe("Nov 2 – Nov 8");
  });
});
