import { describe, expect, it } from "vitest";
import {
  dailyResults,
  intensity,
  monthSummary,
  monthWeeks,
  shiftMonth,
} from "./pnlCalendar";
import type { Trade } from "./portfolio";

let nextId = 0;
/** A trade at noon New York time on a November 2026 day. */
function trade(day: number, realizedPnl?: number): Trade {
  return {
    id: String(nextId++),
    time: Date.UTC(2026, 10, day, 17, 0),
    symbol: "SPY",
    side: realizedPnl === undefined ? "buy" : "sell",
    quantity: 1,
    price: 100,
    ...(realizedPnl === undefined ? {} : { realizedPnl }),
  };
}

describe("P&L calendar", () => {
  it("adds up each day's realized P&L in New York time", () => {
    const days = dailyResults([
      trade(3),
      trade(3, 40),
      trade(3, -10),
      trade(4),
      // 11:30 PM Nov 5 in New York is already Nov 6 in UTC.
      { ...trade(5, 5), time: Date.UTC(2026, 10, 6, 4, 30) },
    ]);
    expect(days.get("2026-11-03")).toEqual({ pnl: 30, trades: 3, closed: 2 });
    expect(days.get("2026-11-04")).toEqual({ pnl: 0, trades: 1, closed: 0 });
    expect(days.get("2026-11-05")?.pnl).toBe(5);
  });

  it("lays out a month Monday first, with blanks around it", () => {
    const weeks = monthWeeks("2026-11");
    // November 1, 2026 is a Sunday: six blanks, then the 1st.
    expect(weeks[0]).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      "2026-11-01",
    ]);
    expect(weeks[1][0]).toBe("2026-11-02");
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it("moves between months, across years too", () => {
    expect(shiftMonth("2026-11", 1)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("sums the month: total, green and red days, best and worst", () => {
    const days = dailyResults([
      trade(3, 40),
      trade(4, -25),
      trade(5, 10),
      trade(6), // a buy only: not a green or red day
    ]);
    expect(monthSummary(days, "2026-11")).toEqual({
      pnl: 25,
      greenDays: 2,
      redDays: 1,
      best: { date: "2026-11-03", pnl: 40 },
      worst: { date: "2026-11-04", pnl: -25 },
    });
    expect(monthSummary(days, "2026-10").best).toBeNull();
  });

  it("colors bigger days more strongly", () => {
    expect(intensity(0, 100)).toBe(0);
    expect(intensity(100, 100)).toBe(1);
    expect(intensity(-25, 100)).toBeGreaterThan(intensity(-5, 100));
  });
});
