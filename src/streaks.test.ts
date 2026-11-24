import { describe, expect, it } from "vitest";
import {
  currentRow,
  runLengths,
  streakStats,
  streakVerdict,
  type StreakRow,
} from "./streaks";

describe("runLengths", () => {
  it("counts days in a row up (positive) or down (negative)", () => {
    expect(runLengths([10, 11, 12, 13, 12, 11, 11, 12])).toEqual([
      0, 1, 2, 3, -1, -2, 0, 1,
    ]);
  });
});

describe("streakStats", () => {
  // Up, up, down, up, up, up, down, down, up, (flat) …
  const closes = [100, 101, 102, 101, 102, 103, 104, 103, 102, 103, 104, 104];

  it("finds the streak going into today", () => {
    expect(streakStats([1, 2, 3, 4]).current).toEqual({
      direction: "up",
      length: 3,
    });
    expect(streakStats([4, 3, 2]).current).toEqual({
      direction: "down",
      length: 2,
    });
    expect(streakStats(closes).current).toBe(null); // last close was flat
  });

  it("counts every length a streak passes through, judged on the next day", () => {
    const { up } = streakStats(closes);
    // 1-day up streaks at closes 1, 4, 9: next day up, up, up.
    // (The 1-day streak at close 10 → 11 is a 2-day streak, counted below.)
    const one = up.find((row) => row.length === 1)!;
    expect(one.times).toBe(3);
    expect(one.nextUpShare).toBe(1);
    // 2-day streaks at closes 2, 5, 10: next day down, up, flat.
    const two = up.find((row) => row.length === 2)!;
    expect(two.times).toBe(3);
    expect(two.nextUpShare).toBeCloseTo(1 / 3);
    // One 3-day streak (close 6), followed by a down day.
    expect(up.find((row) => row.length === 3)).toMatchObject({
      times: 1,
      nextUpShare: 0,
    });
  });

  it("averages the move over the next 5 days", () => {
    const { down } = streakStats(closes);
    // 1-day down streaks at closes 3 (101) and 7 (103): 5 days later 103 and 104.
    const one = down.find((row) => row.length === 1)!;
    expect(one.times).toBe(2);
    expect(one.fiveDayAverage).toBeCloseTo(
      (103 / 101 - 1 + (104 / 103 - 1)) / 2,
    );
  });

  it("doesn't count today's streak, which has no next day yet", () => {
    const { up } = streakStats([1, 2, 3]);
    expect(up.map((row) => row.length)).toEqual([1]);
  });

  it("shows rows up to 7 days, or longer to include today's streak", () => {
    const climb = Array.from({ length: 12 }, (_, i) => 100 + i);
    const stats = streakStats(climb);
    expect(stats.current).toEqual({ direction: "up", length: 11 });
    expect(stats.up.map((row) => row.length)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });
});

describe("currentRow and streakVerdict", () => {
  const row = (times: number, nextUpShare: number): StreakRow => ({
    length: 2,
    times,
    nextUpShare,
    fiveDayAverage: 0,
  });

  it("finds the row matching today's streak", () => {
    const stats = streakStats([100, 101, 102, 103, 102, 103, 104]);
    expect(stats.current).toEqual({ direction: "up", length: 2 });
    expect(currentRow(stats)?.length).toBe(2);
    expect(currentRow(streakStats([1, 1]))).toBe(null);
  });

  it("calls it a coin flip unless it leaned clearly, and says when there's too little to go on", () => {
    expect(streakVerdict(row(175, 0.52))).toBe("About a coin flip");
    expect(streakVerdict(row(40, 0.6))).toBe("Leaned higher");
    expect(streakVerdict(row(40, 0.39))).toBe("Leaned lower");
    expect(streakVerdict(row(9, 0.89))).toBe("Too few times to tell");
    expect(streakVerdict(null)).toBe("Too few times to tell");
  });
});
