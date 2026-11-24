import { describe, expect, it } from "vitest";
import {
  correlation,
  correlationReport,
  correlationSentences,
  dailyMoves,
  type Holding,
  holdingsOf,
  joinNames,
} from "./correlation";
import type { OptionPosition, Position } from "./portfolio";
import { sectorOf } from "./sectors";

const DAY = 86_400;

/** A day-keyed series of moves from a list of percents. */
const series = (values: number[], firstDay = 20_000) =>
  new Map(values.map((value, index) => [firstDay + index, value]));

/** 40 days of made-up moves that zigzag with some noise. */
const base = Array.from(
  { length: 40 },
  (_, i) => Math.sin(i * 1.3) * 0.02 + (i % 3) * 0.003,
);
/** Unrelated to `base`: a different rhythm. */
const other = Array.from({ length: 40 }, (_, i) => (i % 2 ? 0.01 : -0.01));

const long = (symbol: string): Holding => ({ symbol, direction: 1 });
const short = (symbol: string): Holding => ({ symbol, direction: -1 });

const position = (symbol: string, quantity: number): Position => ({
  symbol,
  quantity,
  averageCost: 100,
});
const option = (
  underlying: string,
  type: "call" | "put",
  quantity: number,
): OptionPosition => ({
  contractSymbol: `${underlying}${type}${quantity}`,
  underlying,
  type,
  strike: 100,
  expiration: 0,
  quantity,
  averageCost: 1,
});

describe("dailyMoves", () => {
  it("turns closes into each day's percent move", () => {
    const moves = dailyMoves([
      { time: 10 * DAY, close: 100 },
      { time: 11 * DAY + 3600, close: 110 },
      { time: 12 * DAY, close: 99 },
    ]);
    expect([...moves.keys()]).toEqual([11, 12]);
    expect(moves.get(11)).toBeCloseTo(0.1);
    expect(moves.get(12)).toBeCloseTo(-0.1);
  });
});

describe("correlation", () => {
  it("is 1 for stocks that move alike and -1 for opposites", () => {
    expect(
      correlation(series(base), series(base.map((v) => v * 2))),
    ).toBeCloseTo(1);
    expect(correlation(series(base), series(base.map((v) => -v)))).toBeCloseTo(
      -1,
    );
  });

  it("is near 0 for unrelated stocks", () => {
    expect(Math.abs(correlation(series(base), series(other))!)).toBeLessThan(
      0.3,
    );
  });

  it("only compares days both stocks traded", () => {
    // B is missing the first 10 days; those of A's must be ignored.
    const a = series([...other.slice(0, 10), ...base]);
    const b = series(
      base.map((v) => v * 3),
      20_010,
    );
    expect(correlation(a, b)).toBeCloseTo(1);
  });

  it("uses only the last `days` shared days", () => {
    // Opposite for 40 days, then alike for the last 30.
    const a = series([...base, ...base.slice(0, 30)]);
    const b = series([...base.map((v) => -v), ...base.slice(0, 30)]);
    expect(correlation(a, b, 30)).toBeCloseTo(1);
    expect(correlation(a, b, 70)!).toBeLessThan(0.5);
  });

  it("is null with too few shared days or a flat stock", () => {
    expect(
      correlation(series(base.slice(0, 10)), series(base.slice(0, 10))),
    ).toBe(null);
    expect(correlation(series(base), series(Array(40).fill(0)))).toBe(null);
  });
});

describe("holdingsOf", () => {
  it("reads shares, shorts, and options as bets on a rise or fall", () => {
    const holdings = holdingsOf({
      positions: { AAPL: position("AAPL", 10), TSLA: position("TSLA", -5) },
      options: {
        a: option("NVDA", "call", 1), // bought call: rise
        b: option("AMD", "put", 2), // bought put: fall
        c: option("KO", "put", -1), // sold put: rise
        d: option("MSFT", "call", -1), // sold call: fall
      },
    });
    expect(holdings).toEqual([
      long("AAPL"),
      short("AMD"),
      long("KO"),
      short("MSFT"),
      long("NVDA"),
      short("TSLA"),
    ]);
  });

  it("leaves out a stock whose positions cancel out", () => {
    expect(
      holdingsOf({
        positions: { SPY: position("SPY", 100) },
        options: { p: option("SPY", "put", 1) },
      }),
    ).toEqual([]);
  });
});

describe("correlationReport", () => {
  const moves = new Map([
    ["AAPL", series(base)],
    ["MSFT", series(base.map((v) => v * 1.5 + 0.001))],
    ["NVDA", series(base.map((v) => v * 2))],
    ["KO", series(other)],
  ]);

  it("groups positions that move together into one bet", () => {
    const report = correlationReport(
      [long("AAPL"), long("KO"), long("MSFT"), long("NVDA")],
      moves,
    );
    expect(report.groups).toHaveLength(1);
    expect(report.groups[0].holdings.map((h) => h.symbol)).toEqual([
      "AAPL",
      "MSFT",
      "NVDA",
    ]);
    expect(report.groups[0].average).toBeCloseTo(1);
    expect(report.hedges).toEqual([]);
    expect(report.matrix[0][0]).toBe(1);
    expect(report.matrix[0][2]).toBeCloseTo(1);
  });

  it("calls a long and a short on look-alike stocks a hedge, not one bet", () => {
    const report = correlationReport([long("AAPL"), short("MSFT")], moves);
    expect(report.groups).toEqual([]);
    expect(report.hedges).toHaveLength(1);
    expect(report.hedges[0].value).toBeCloseTo(-1);
    // The grid still shows how the stocks themselves move.
    expect(report.matrix[0][1]).toBeCloseTo(1);
  });

  it("counts two shorts on look-alike stocks as one bet", () => {
    const report = correlationReport([short("AAPL"), short("NVDA")], moves);
    expect(report.groups).toHaveLength(1);
  });

  it("draws the line for one bet at 0.7", () => {
    // Partly alike: about 0.77 and about 0.59 with AAPL.
    const partly = new Map([
      ["AAPL", series(base)],
      ["CLOSE", series(base.map((v, i) => v + other[i] * 1.2))],
      ["LOOSE", series(base.map((v, i) => v + other[i] * 2))],
    ]);
    const close = correlationReport([long("AAPL"), long("CLOSE")], partly);
    expect(close.matrix[0][1]).toBeCloseTo(0.77, 2);
    expect(close.groups).toHaveLength(1);
    const loose = correlationReport([long("AAPL"), long("LOOSE")], partly);
    expect(loose.matrix[0][1]).toBeCloseTo(0.59, 2);
    expect(loose.groups).toEqual([]);
  });

  it("leaves a stock without history as unknown", () => {
    const report = correlationReport([long("AAPL"), long("ZZZ")], moves);
    expect(report.matrix[0][1]).toBe(null);
    expect(report.groups).toEqual([]);
  });
});

describe("correlationSentences", () => {
  const moves = new Map([
    ["AAPL", series(base)],
    ["MSFT", series(base.map((v) => v * 1.5))],
    ["NVDA", series(base.map((v) => v * 2))],
    ["SPY", series(base.map((v) => v * 0.5))],
    ["KO", series(other)],
  ]);

  it("names the sector when a group is all one sector", () => {
    const report = correlationReport(
      [long("AAPL"), long("MSFT"), long("NVDA")],
      moves,
    );
    expect(correlationSentences(report, sectorOf)).toEqual([
      "⚠️ AAPL, MSFT and NVDA: These 3 win and lose together (1.00), so they're one bet on tech.",
    ]);
  });

  it("says 'really one bet' across sectors", () => {
    const report = correlationReport([long("AAPL"), long("SPY")], moves);
    expect(correlationSentences(report, sectorOf)[0]).toContain(
      "really one bet",
    );
  });

  it("explains hedges and well-spread positions", () => {
    expect(
      correlationSentences(
        correlationReport([long("AAPL"), short("MSFT")], moves),
        sectorOf,
      ),
    ).toEqual([
      "🛡️ AAPL and MSFT (short) mostly cancel out: when one loses, the other tends to gain.",
    ]);
    expect(
      correlationSentences(
        correlationReport([long("AAPL"), long("KO")], moves),
        sectorOf,
      )[0],
    ).toContain("move fairly independently");
  });

  it("says nothing with fewer than 2 positions", () => {
    expect(
      correlationSentences(correlationReport([long("AAPL")], moves), sectorOf),
    ).toEqual([]);
  });
});

describe("joinNames", () => {
  it("joins names the way a sentence does", () => {
    expect(joinNames(["A"])).toBe("A");
    expect(joinNames(["A", "B"])).toBe("A and B");
    expect(joinNames(["A", "B", "C"])).toBe("A, B and C");
  });
});
