import { describe, expect, it } from "vitest";
import { fibonacciLevels, newFibDrawing, reverseFib } from "./fibonacci";

describe("Fibonacci retracement", () => {
  it("puts 0% at the end of the move and 100% at the start", () => {
    const levels = fibonacciLevels(100, 200);
    expect(levels[0]).toEqual({ ratio: 0, price: 200 });
    expect(levels[levels.length - 1]).toEqual({ ratio: 1, price: 100 });
  });

  it("finds the 61.8% pullback of an uptrend", () => {
    const golden = fibonacciLevels(100, 200).find(
      (level) => level.ratio === 0.618,
    );
    expect(golden?.price).toBeCloseTo(138.2);
  });

  it("works for a downtrend drawn high to low", () => {
    const half = fibonacciLevels(200, 100).find((level) => level.ratio === 0.5);
    expect(half?.price).toBe(150);
  });

  it("shows only the levels the user picked, including extensions", () => {
    const levels = fibonacciLevels(100, 200, [1.618, 0.5]);
    expect(levels.map((level) => level.ratio)).toEqual([0.5, 1.618]);
    expect(levels[1].price).toBeCloseTo(38.2);
  });

  it("reverses direction without losing settings", () => {
    const drawing = { ...newFibDrawing(100, 200), visible: false };
    expect(reverseFib(drawing)).toMatchObject({
      start: 200,
      end: 100,
      visible: false,
    });
  });
});
