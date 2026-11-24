import { describe, expect, it } from "vitest";
import type { ClosedTrade } from "./tradeStats";
import { newYorkSlot, slotOf, TIME_SLOTS, timeGrid } from "./tradeTimes";

/** A New York wall-clock time in November 2026 (Eastern Standard Time, UTC−5). */
const ny = (date: string, hhmm: string) =>
  Date.parse(`${date}T${hhmm}:00-05:00`);
const trade = (openedAt: number, pnl: number) =>
  ({ openedAt, pnl }) as ClosedTrade;

describe("slotOf", () => {
  it("splits the day into pre-market, the first half hour, hours, and after hours", () => {
    const at = (h: number, m: number) => TIME_SLOTS[slotOf(h * 60 + m)];
    expect(at(8, 0)).toBe("Pre-market");
    expect(at(9, 29)).toBe("Pre-market");
    expect(at(9, 30)).toBe("9:30–10");
    expect(at(9, 59)).toBe("9:30–10");
    expect(at(10, 0)).toBe("10–11");
    expect(at(12, 45)).toBe("12–1");
    expect(at(15, 59)).toBe("3–4");
    expect(at(16, 0)).toBe("After hours");
  });
});

describe("newYorkSlot", () => {
  it("reads the weekday and time in New York, whatever the computer's time zone", () => {
    // Monday Nov 23, 2026 at 9:45 New York time.
    expect(newYorkSlot(ny("2026-11-23", "09:45"))).toEqual({ day: 0, slot: 1 });
    // Friday at 3:15 PM.
    expect(newYorkSlot(ny("2026-11-20", "15:15"))).toEqual({ day: 4, slot: 7 });
    // Saturday: no weekday column.
    expect(newYorkSlot(ny("2026-11-21", "11:00")).day).toBe(null);
  });
});

describe("timeGrid", () => {
  const trades = [
    trade(ny("2026-11-17", "10:05"), 300), // Tue 10–11
    trade(ny("2026-11-17", "10:40"), 120), // Tue 10–11
    trade(ny("2026-11-24", "10:15"), -20), // Tue 10–11
    trade(ny("2026-11-23", "09:31"), -200), // Mon 9:30–10
    trade(ny("2026-11-16", "09:50"), -110), // Mon 9:30–10
    trade(ny("2026-11-20", "14:10"), 500), // Fri 2–3, only one trade
    trade(ny("2026-11-21", "12:00"), 50), // Saturday
  ];
  const grid = timeGrid(trades);

  it("adds up each square by when the trade was opened", () => {
    expect(grid.cells[1][2]).toEqual({ trades: 3, wins: 2, pnl: 400 });
    expect(grid.cells[0][1]).toEqual({ trades: 2, wins: 0, pnl: -310 });
    expect(grid.cells[4][6]).toEqual({ trades: 1, wins: 1, pnl: 500 });
  });

  it("totals each day and each time", () => {
    expect(grid.byDay.map((cell) => cell.pnl)).toEqual([-310, 400, 0, 0, 500]);
    expect(grid.bySlot[1]).toEqual({ trades: 2, wins: 0, pnl: -310 });
    expect(grid.bySlot[2].trades).toBe(3);
  });

  it("picks the best and worst squares with at least 2 trades", () => {
    // Friday 2–3 made more, but from a single trade.
    expect(grid.best).toMatchObject({ day: 1, slot: 2 });
    expect(grid.worst).toMatchObject({ day: 0, slot: 1 });
  });

  it("files a trade under when it was opened, not when it was closed", () => {
    const held = {
      openedAt: ny("2026-11-23", "09:40"), // Monday 9:30–10
      closedAt: ny("2026-11-25", "15:30"), // Wednesday 3–4
      pnl: 75,
    } as ClosedTrade;
    const single = timeGrid([held]);
    expect(single.cells[0][1].trades).toBe(1);
    expect(single.cells[2][7].trades).toBe(0);
  });

  it("leaves weekend trades off the grid and counts them", () => {
    expect(grid.weekend).toBe(1);
  });

  it("has no best or worst without enough trades", () => {
    const sparse = timeGrid([trade(ny("2026-11-23", "11:00"), 50)]);
    expect(sparse.best).toBe(null);
    expect(sparse.worst).toBe(null);
  });

  it("only calls a square best when it made money, and worst when it lost", () => {
    const losing = timeGrid([
      trade(ny("2026-11-23", "11:00"), -50),
      trade(ny("2026-11-23", "11:20"), -10),
    ]);
    expect(losing.best).toBe(null);
    expect(losing.worst).toMatchObject({ day: 0, slot: 3 });
  });
});
