import { describe, expect, it } from "vitest";
import type { Trade } from "./portfolio";
import { reportCard, shiftWeek, weekStartOf } from "./reportCard";

/** Noon in New York on a November 2026 day (EST, UTC−5). */
const nov = (day: number, minute = 0) => Date.UTC(2026, 10, day, 17, minute);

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
const letters = (card: ReturnType<typeof reportCard>) =>
  Object.fromEntries(card.grades.map((grade) => [grade.habit, grade.letter]));

describe("weekly report card", () => {
  it("runs Monday to Sunday in New York", () => {
    // Tue Nov 3 2026 → week of Mon Nov 2.
    expect(weekStartOf(nov(3))).toBe("2026-11-02");
    // Sunday Nov 8 still belongs to that week.
    expect(weekStartOf(nov(8))).toBe("2026-11-02");
    expect(shiftWeek("2026-11-02", -1)).toBe("2026-10-26");
  });

  it("gives straight A's for disciplined trades", () => {
    const trades = history(
      trade(nov(2), "buy", 500, { stopLoss: 495, takeProfit: 515 }),
      trade(nov(2, 30), "sell", 515, { realizedPnl: 150 }),
      trade(nov(3), "buy", 500, { stopLoss: 495 }),
      trade(nov(3, 30), "sell", 495, { realizedPnl: -50, trigger: "stop" }),
    );
    const card = reportCard(trades, "2026-11-02");
    expect(letters(card)).toEqual({
      "Stop losses": "A",
      "Trade size": "A",
      "Revenge trades": "A",
      "Winners vs losers": "A",
    });
    expect(card.overall).toBe("A");
    expect(card.focus).toBeNull();
    expect(card).toMatchObject({
      trades: 4,
      closed: 2,
      pnl: 100,
      winRate: 0.5,
    });
  });

  it("marks down missing stops, big risk, and revenge trades", () => {
    const trades = history(
      trade(nov(2), "buy", 500),
      trade(nov(2, 10), "sell", 490, { realizedPnl: -100 }),
      // Two minutes after the loss, with a stop $100 away on 50 shares: 5% risk.
      trade(nov(2, 12), "buy", 500, { stopLoss: 400, quantity: 50 }),
    );
    const card = reportCard(trades, "2026-11-02");
    expect(letters(card)).toMatchObject({
      "Stop losses": "C",
      "Trade size": "F",
      "Revenge trades": "B",
      "Winners vs losers": null,
    });
    expect(card.focus).toContain("Risk per trade");
  });

  it("says there's nothing to grade in an empty week", () => {
    const card = reportCard([], "2026-11-02");
    expect(card.overall).toBeNull();
    expect(card.grades.every((grade) => grade.letter === null)).toBe(true);
  });

  it("leaves out trades from other weeks", () => {
    const trades = history(trade(nov(9), "buy", 500));
    expect(reportCard(trades, "2026-11-02").trades).toBe(0);
  });
});
