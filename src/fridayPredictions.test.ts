import { describe, expect, it } from "vitest";
import {
  fridayClose,
  isPast,
  loadPredictions,
  openFriday,
  type Prediction,
  predictionProblem,
  predictionStats,
  score,
} from "./fridayPredictions";
import type { Candle } from "./marketApi";

/** A time in New York in November 2026 (EST is UTC−5). */
const ny = (day: number, hour: number) => Date.UTC(2026, 10, day, hour + 5);

function guess(extra: Partial<Prediction>): Prediction {
  return {
    id: "x",
    symbol: "SPY",
    friday: "2026-11-13",
    guess: 750,
    priceThen: 740,
    madeAt: 0,
    ...extra,
  };
}

describe("Friday predictions", () => {
  it("opens this week's Friday until its 4 PM close, then next week's", () => {
    expect(openFriday(ny(9, 10))).toBe("2026-11-13"); // Monday
    expect(openFriday(ny(13, 15))).toBe("2026-11-13"); // Friday 3 PM
    expect(openFriday(ny(13, 16))).toBe("2026-11-20"); // Friday 4 PM
    expect(openFriday(ny(14, 12))).toBe("2026-11-20"); // Saturday
    expect(openFriday(ny(15, 12))).toBe("2026-11-20"); // Sunday
  });

  it("knows when a Friday's close is in", () => {
    expect(isPast("2026-11-13", ny(13, 15))).toBe(false);
    expect(isPast("2026-11-13", ny(13, 16))).toBe(true);
    expect(isPast("2026-11-13", ny(16, 9))).toBe(true);
  });

  it("explains guesses it can't take", () => {
    const list = [guess({})];
    expect(predictionProblem(list, "SPY", 760, "2026-11-13")).toContain(
      "already have a guess for SPY",
    );
    expect(predictionProblem(list, "QQQ", 0, "2026-11-13")).toContain("price");
    expect(predictionProblem([], "!!", 10, "2026-11-13")).toContain("ticker");
    const full = ["A", "B", "C", "D", "E"].map((symbol) => guess({ symbol }));
    expect(predictionProblem(full, "F", 10, "2026-11-13")).toContain("up to 5");
    expect(predictionProblem(list, "QQQ", 600, "2026-11-13")).toBeNull();
  });

  it("uses Friday's close, or Thursday's when Friday is a holiday", () => {
    const candles = (dates: string[]): Candle[] =>
      dates.map((date, i) => ({
        time: Date.parse(`${date}T00:00:00Z`) / 1000,
        open: 1,
        high: 1,
        low: 1,
        close: 100 + i,
        volume: 1,
      }));
    expect(
      fridayClose(
        candles(["2026-11-12", "2026-11-13", "2026-11-16"]),
        "2026-11-13",
      ),
    ).toBe(101);
    expect(
      fridayClose(candles(["2026-11-25", "2026-11-26"]), "2026-11-27"),
    ).toBe(101);
    expect(fridayClose(candles(["2026-11-02"]), "2026-11-13")).toBeNull();
  });

  it("rates how close the guess was and whether the direction was right", () => {
    expect(score(guess({}))).toBeNull(); // Friday hasn't happened
    expect(score(guess({ actual: 751 }))).toMatchObject({
      rating: "Bullseye",
      rightDirection: true,
    });
    expect(score(guess({ actual: 760 }))?.rating).toBe("Good");
    expect(score(guess({ actual: 700 }))).toMatchObject({
      rating: "Miss",
      rightDirection: false,
    });
  });

  it("totals up scored guesses", () => {
    const stats = predictionStats([
      guess({ actual: 750 }),
      guess({ actual: 765 }),
      guess({}),
    ]);
    expect(stats).toMatchObject({ scored: 2, bullseyes: 1, rightDirection: 2 });
    expect(stats.averageError).toBeCloseTo((0 + 15 / 765) / 2);
    expect(loadPredictions({ getItem: () => "{bad" })).toEqual([]);
  });
});
