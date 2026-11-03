import { describe, expect, it } from "vitest";
import {
  findLoopholes,
  MAX_STRATEGIES,
  readPlan,
  runBacktest,
  scoreStrategy,
  type Strategy,
  summarize,
} from "./backtest";
import type { Candle } from "./marketApi";

/** Daily candles from [open, high, low, close] rows. */
function candles(rows: Array<[number, number, number, number]>): Candle[] {
  return rows.map(([open, high, low, close], i) => ({
    time: i * 86_400,
    open,
    high,
    low,
    close,
    volume: 1_000,
  }));
}

/** 25 quiet days around $100, then the rows given. */
function afterQuietDays(rows: Array<[number, number, number, number]>) {
  const quiet: Array<[number, number, number, number]> = Array.from(
    { length: 25 },
    () => [100, 101, 99, 100],
  );
  return candles([...quiet, ...rows]);
}

const breakout: Strategy = {
  side: "long",
  entry: { kind: "breakout", days: 20 },
  stopPercent: 5,
  targetPercent: 10,
};

describe("reading a plan in plain words", () => {
  it("finds the entry, stop, target, and time limit", () => {
    const reading = readPlan(
      "Buy when RSI drops below 25. Stop loss 4%, take profit 12%, sell after 10 days.",
    );
    expect(reading.strategy).toEqual({
      side: "long",
      entry: { kind: "rsiBelow", level: 25 },
      stopPercent: 4,
      targetPercent: 12,
      maxHold: 10,
    });
    expect(reading.missing).toEqual([]);
  });

  it("understands shorts and moving-average crosses", () => {
    const reading = readPlan(
      "Short when price closes below the 50-day moving average, stop 3%",
    );
    expect(reading.strategy?.side).toBe("short");
    expect(reading.strategy?.entry).toEqual({
      kind: "crossBelowSma",
      period: 50,
    });
    expect(reading.strategy?.stopPercent).toBe(3);
  });

  it("says what is missing instead of guessing an entry", () => {
    const reading = readPlan("I buy good companies and hope");
    expect(reading.strategy).toBeNull();
    expect(reading.missing[0]).toMatch(/When to enter/);
    expect(reading.missing.some((line) => line.includes("stop loss"))).toBe(
      true,
    );
  });
});

describe("running a strategy on past candles", () => {
  it("enters at the next open and exits at the target", () => {
    const trades = runBacktest(
      afterQuietDays([
        [100, 103, 100, 102.5], // closes above the 20-day high: signal
        [103, 104, 102, 103.5], // enters at this open, $103
        [104, 114, 103, 113], // reaches the $113.30 target
      ]),
      breakout,
    );
    expect(trades).toHaveLength(1);
    expect(trades[0].entryPrice).toBe(103);
    expect(trades[0].reason).toBe("target");
    expect(trades[0].returnFraction).toBeCloseTo(0.1);
  });

  it("counts the stop first when one candle reaches both", () => {
    const [trade] = runBacktest(
      afterQuietDays([
        [100, 103, 100, 102.5],
        [100, 112, 94, 100], // both $95 stop and $110 target inside
      ]),
      breakout,
    );
    expect(trade.reason).toBe("stop");
    expect(trade.returnFraction).toBeCloseTo(-0.05);
  });

  it("fills a gap past the stop at the open, worse than planned", () => {
    const [trade] = runBacktest(
      afterQuietDays([
        [100, 103, 100, 102.5],
        [100, 101, 99, 100],
        [90, 91, 88, 89], // opens below the $95 stop
      ]),
      breakout,
    );
    expect(trade.gappedPastStop).toBe(true);
    expect(trade.exitPrice).toBe(90);
  });
});

describe("loopholes", () => {
  it("warns when buying and holding did better and when a rule never fired", () => {
    const rising = afterQuietDays([
      [100, 103, 100, 102.5],
      [103, 104, 97, 98], // stopped out at $97.85
      [98, 150, 98, 150],
    ]);
    const flat = afterQuietDays([[100, 101, 99, 100]]);
    const results = [
      summarize("UP", rising, runBacktest(rising, breakout)),
      summarize("FLAT", flat, runBacktest(flat, breakout)),
    ];
    const text = findLoopholes(breakout, results).map((hole) => hole.text);
    expect(
      text.some((line) =>
        line.startsWith("Just buying and holding did better on UP"),
      ),
    ).toBe(true);
    expect(text.some((line) => line.includes("never fired on FLAT"))).toBe(
      true,
    );
  });
});

describe("comparing strategies", () => {
  it("allows five strategies, one for each weekday", () => {
    expect(MAX_STRATEGIES).toBe(5);
  });

  it("scores a strategy across every stock it was tested on", () => {
    const winner = afterQuietDays([
      [100, 103, 100, 102.5],
      [103, 104, 102, 103.5],
      [104, 114, 103, 104], // +10% at the target; holding made only 4%
    ]);
    const flat = afterQuietDays([[100, 101, 99, 100]]);
    const score = scoreStrategy([
      summarize("WIN", winner, runBacktest(winner, breakout)),
      summarize("FLAT", flat, runBacktest(flat, breakout)),
    ]);
    expect(score.trades).toBe(1);
    expect(score.winRate).toBe(1);
    expect(score.averageTrade).toBeCloseTo(0.1);
    expect(score.beatHold).toBe(1);
    expect(score.stocksTested).toBe(2);
  });

  it("names the history that was tested", () => {
    const flat = afterQuietDays([[100, 101, 99, 100]]);
    const results = [summarize("FLAT", flat, runBacktest(flat, breakout))];
    const text = findLoopholes(breakout, results, "5y").map(
      (hole) => hole.text,
    );
    expect(text.some((line) => line.includes("in the past 5 years"))).toBe(
      true,
    );
    expect(
      text.some((line) => line.includes("five years of daily candles")),
    ).toBe(true);
  });
});
