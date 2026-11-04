import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import {
  buy,
  buyAndHoldValue,
  CONTEXT_DAYS,
  isFinished,
  nextDay,
  type Run,
  runValue,
  SCENARIOS,
  scenarioRange,
  sell,
  startRun,
  summarizeRun,
} from "./timeMachine";

/** Daily candles from Dec 1 2021, with the given closes. */
function daily(closes: number[]): Candle[] {
  return closes.map((close, index) => ({
    time: Date.UTC(2021, 11, 1 + index) / 1000,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
  }));
}

// 40 flat days at $100, then 10 days climbing $5 a day.
const candles = daily([
  ...Array.from({ length: 40 }, () => 100),
  ...Array.from({ length: 10 }, (_, i) => 105 + i * 5),
]);
const scenario = {
  ...SCENARIOS[0],
  start: "2022-01-05",
  end: "2022-01-19",
};

function must(result: Run | string): Run {
  if (typeof result === "string") throw new Error(result);
  return result;
}

describe("time machine", () => {
  it("finds the run in the candles, with a month of context before it", () => {
    const range = scenarioRange(candles, scenario);
    expect(range).toEqual({ first: 35, last: 49 });
    expect(range!.first).toBeGreaterThanOrEqual(CONTEXT_DAYS);
    expect(
      scenarioRange(candles, { ...scenario, start: "2030-01-01" }),
    ).toBeNull();
  });

  it("every built-in scenario has a story and runs forward in time", () => {
    for (const item of SCENARIOS) {
      expect(item.start < item.end, item.id).toBe(true);
      expect(item.story.length, item.id).toBeGreaterThan(40);
    }
  });

  it("buys and sells at the day's close, and steps forward", () => {
    let run = startRun(scenario.id, { first: 35, last: 49 });
    run = must(buy(run, 50, candles[run.index].close));
    expect(run).toMatchObject({ cash: 5000, shares: 50 });
    for (let i = 0; i < 10; i++) run = nextDay(run);
    // Day 45 closes at $130: 50 shares are worth $6,500.
    expect(runValue(run, candles)).toBe(11_500);
    run = must(sell(run, 20, candles[run.index].close));
    expect(run).toMatchObject({ cash: 7600, shares: 30 });
  });

  it("explains orders it can't fill", () => {
    const run = startRun(scenario.id, { first: 35, last: 49 });
    expect(buy(run, 200, 100)).toContain("You can afford 100 shares");
    expect(sell(run, 1, 100)).toBe("You don't own any shares yet.");
    expect(buy(run, 1.5, 100)).toContain("whole number");
  });

  it("compares the result with buying on day one and holding", () => {
    let run = startRun(scenario.id, { first: 35, last: 49 });
    while (!isFinished(run)) run = nextDay(run);
    // Held cash the whole time; buy-and-hold rode $100 to $150.
    expect(buyAndHoldValue(run, candles)).toBeCloseTo(15_000);
    const summary = summarizeRun(run, candles);
    expect(summary.returnFraction).toBe(0);
    expect(summary.holdReturn).toBeCloseTo(0.5);
    expect(summary.edge).toBeCloseTo(-0.5);
    expect(summary.daysInMarket).toBe(0);
  });
});
