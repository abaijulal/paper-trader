import { describe, expect, it } from "vitest";
import {
  dailyDay,
  dailyNumber,
  dailyPick,
  dailyStats,
  newYorkToday,
  shareText,
} from "./dailyChart";
import { AHEAD, GAME_STOCKS, SHOWN } from "./guessGame";
import type { Candle } from "./marketApi";

describe("daily chart", () => {
  it("numbers the days from launch", () => {
    expect(dailyNumber("2026-11-03")).toBe(1);
    expect(dailyNumber("2026-11-14")).toBe(12);
  });

  it("uses the New York date, so late-night players elsewhere still match", () => {
    // 11 PM Nov 3 in New York is already Nov 4 in UTC.
    expect(newYorkToday(Date.UTC(2026, 10, 4, 4, 0))).toBe("2026-11-03");
  });

  it("gives everyone the same chart on the same day, and a new one the next day", () => {
    expect(dailyPick("2026-11-05")).toEqual(dailyPick("2026-11-05"));
    const week = ["05", "06", "07", "08", "09", "10", "11"].map((day) =>
      JSON.stringify(dailyPick(`2026-11-${day}`)),
    );
    expect(new Set(week).size).toBeGreaterThan(5);
    const { symbol, target } = dailyPick("2026-11-05");
    expect(GAME_STOCKS).toContain(symbol);
    expect(target < "2026-10-07").toBe(true);
    expect(target > "2022-11-01").toBe(true);
  });

  it("stops on the first trading day on or after the target, with room around it", () => {
    const candles: Candle[] = Array.from({ length: 200 }, (_, i) => ({
      time: Date.UTC(2024, 0, 1 + i) / 1000,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 1,
    }));
    expect(dailyDay(candles, "2024-04-10")).toBe(100);
    expect(dailyDay(candles, "2023-01-01")).toBe(SHOWN - 1);
    expect(dailyDay(candles, "2030-01-01")).toBe(200 - 1 - AHEAD);
  });

  it("counts a streak of right answers on days in a row", () => {
    const stats = dailyStats([
      { date: "2026-11-03", guess: "up", correct: true },
      { date: "2026-11-05", guess: "up", correct: true },
      { date: "2026-11-06", guess: "down", correct: true },
    ]);
    expect(stats).toEqual({ played: 3, right: 3, streak: 2 });
  });

  it("shares a result without naming the stock", () => {
    const text = shareText(
      { date: "2026-11-04", guess: "up", correct: true },
      3,
    );
    expect(text).toBe(
      "Paper Trader Daily #2 ✓\nCalled the 5-day move · daily streak 3 🔥",
    );
  });
});
