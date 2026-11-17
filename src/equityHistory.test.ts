import { describe, expect, it } from "vitest";
import { addSnapshot, cleanHistory, startOfDayValue } from "./equityHistory";

describe("account value history", () => {
  it("keeps at most one price snapshot a minute", () => {
    let history = addSnapshot([], { time: 0, value: 100 });
    history = addSnapshot(history, { time: 30_000, value: 101 });
    history = addSnapshot(history, { time: 61_000, value: 102 });
    expect(history.map((snapshot) => snapshot.value)).toEqual([100, 102]);
  });

  it("always records a trade", () => {
    const history = addSnapshot(
      [{ time: 0, value: 100 }],
      { time: 1, value: 99 },
      true,
    );
    expect(history).toHaveLength(2);
  });

  it("measures today from the last value before midnight", () => {
    const now = new Date(2026, 9, 26, 14, 0);
    const yesterday = new Date(2026, 9, 25, 15, 0).getTime();
    const thisMorning = new Date(2026, 9, 26, 9, 30).getTime();
    expect(
      startOfDayValue(
        [
          { time: yesterday, value: 100_500 },
          { time: thisMorning, value: 101_000 },
        ],
        now,
      ),
    ).toBe(100_500);
  });

  it("has no starting value before any snapshot", () => {
    expect(startOfDayValue([], new Date())).toBeNull();
  });

  it("drops a point from the future so the chart stays in order", () => {
    // Saved while the computer's clock was set to Dec 3.
    const saved = [
      { time: 1000, value: 100_000 },
      { time: 9_000_000, value: 99_000 },
      { time: 2000, value: 100_500 },
    ];
    expect(cleanHistory(saved, 5000)).toEqual([
      { time: 1000, value: 100_000 },
      { time: 2000, value: 100_500 },
    ]);
  });

  it("keeps one point per time and skips damaged ones", () => {
    expect(
      cleanHistory(
        [
          { time: 1000, value: 1 },
          { time: 1000, value: 2 },
          { time: "x", value: 3 },
          null,
          { time: 1500, value: Number.NaN },
        ],
        5000,
      ),
    ).toEqual([{ time: 1000, value: 2 }]);
    expect(cleanHistory("not a list", 5000)).toEqual([]);
  });

  it("replaces later points when a new one is added, keeping order", () => {
    const history = [
      { time: 1000, value: 1 },
      { time: 9_000_000, value: 2 },
    ];
    expect(addSnapshot(history, { time: 2000, value: 3 }, true)).toEqual([
      { time: 1000, value: 1 },
      { time: 2000, value: 3 },
    ]);
  });
});
