import { describe, expect, it } from "vitest";
import {
  atmImpliedVolatility,
  ivRank,
  ivRankText,
  pickIvExpiration,
  rollingVolatility,
} from "./ivRank";
import type { OptionChain, OptionQuote } from "./marketApi";

const DAY = 86_400;
const NOW = Date.UTC(2026, 10, 24, 15) / 1000;
const inDays = (days: number) => Date.UTC(2026, 10, 24) / 1000 + days * DAY;

const quote = (
  type: "call" | "put",
  strike: number,
  impliedVolatility: number | null,
): OptionQuote => ({
  contractSymbol: `AAPL${type}${strike}`,
  type,
  strike,
  expiration: inDays(30),
  bid: 1,
  ask: 1.2,
  last: 1.1,
  volume: null,
  openInterest: null,
  impliedVolatility,
  inTheMoney: false,
  greeks: null,
});

const chain = (spot: number, quotes: OptionQuote[]) =>
  ({
    symbol: "AAPL",
    underlyingPrice: spot,
    calls: quotes.filter((q) => q.type === "call"),
    puts: quotes.filter((q) => q.type === "put"),
  }) as OptionChain;

describe("rollingVolatility", () => {
  it("is zero for a stock that never moves", () => {
    expect(rollingVolatility(Array(30).fill(100))).toEqual(Array(9).fill(0));
  });

  it("annualizes daily swings: ±1% every day is about 16% a year", () => {
    const closes = [100];
    for (let day = 0; day < 22; day++) {
      closes.push(closes[closes.length - 1] * (day % 2 ? 1.01 : 0.99));
    }
    const [first] = rollingVolatility(closes, 21);
    expect(first).toBeGreaterThan(0.15);
    expect(first).toBeLessThan(0.17);
  });

  it("gives one swing per full window, oldest first", () => {
    const calm = Array.from({ length: 22 }, (_, i) => 100 + (i % 2) * 0.1);
    const wild = Array.from({ length: 21 }, (_, i) => 100 + (i % 2) * 5);
    const swings = rollingVolatility([...calm, ...wild], 21);
    expect(swings).toHaveLength(22);
    expect(swings[0]).toBeLessThan(swings[swings.length - 1]);
  });

  it("returns nothing with less than a window of prices", () => {
    expect(rollingVolatility([100, 101, 102], 21)).toEqual([]);
  });
});

describe("atmImpliedVolatility", () => {
  it("averages the call and put at the strike nearest the price", () => {
    const result = atmImpliedVolatility(
      chain(101, [
        quote("call", 95, 0.5),
        quote("call", 100, 0.3),
        quote("put", 100, 0.26),
        quote("put", 105, 0.5),
      ]),
    );
    expect(result).toBeCloseTo(0.28);
  });

  it("skips strikes with no IV", () => {
    const result = atmImpliedVolatility(
      chain(100, [quote("call", 100, null), quote("call", 102, 0.4)]),
    );
    expect(result).toBeCloseTo(0.4);
  });

  it("gives up when the nearest IV is far from the price", () => {
    expect(atmImpliedVolatility(chain(100, [quote("call", 150, 0.4)]))).toBe(
      null,
    );
  });
});

describe("pickIvExpiration", () => {
  it("picks the expiration closest to a month out", () => {
    const dates = [inDays(1), inDays(8), inDays(29), inDays(57)];
    expect(pickIvExpiration(dates, NOW)).toBe(inDays(29));
  });

  it("skips ones under a week away when a later one exists", () => {
    expect(pickIvExpiration([inDays(3), inDays(80)], NOW)).toBe(inDays(80));
    expect(pickIvExpiration([inDays(3)], NOW)).toBe(inDays(3));
  });

  it("is null with no expirations", () => {
    expect(pickIvExpiration([], NOW)).toBe(null);
  });
});

describe("ivRank", () => {
  // Monthly swings from 10% to 50%.
  const swings = Array.from({ length: 41 }, (_, i) => 0.1 + i * 0.01);

  it("places IV in the year's range of real swings", () => {
    const result = ivRank(0.3, swings)!;
    expect(result.rank).toBe(50);
    expect(result.low).toBeCloseTo(0.1);
    expect(result.high).toBeCloseTo(0.5);
    expect(result.recent).toBeCloseTo(0.5);
    expect(result.verdict).toBe("normal");
  });

  it("calls low IV cheap and high IV expensive", () => {
    expect(ivRank(0.15, swings)!.verdict).toBe("cheap");
    expect(ivRank(0.45, swings)!.verdict).toBe("expensive");
  });

  it("uses 30 and 70 as the edges of normal", () => {
    expect(ivRank(0.22, swings)!.verdict).toBe("normal"); // rank 30
    expect(ivRank(0.38, swings)!.verdict).toBe("normal"); // rank 70
    expect(ivRank(0.21, swings)!.verdict).toBe("cheap"); // rank 28
    expect(ivRank(0.39, swings)!.verdict).toBe("expensive"); // rank 73
  });

  it("clamps IV outside the range to 0 and 100", () => {
    expect(ivRank(0.05, swings)!.rank).toBe(0);
    expect(ivRank(0.9, swings)!.rank).toBe(100);
  });

  it("needs enough history and a real range", () => {
    expect(ivRank(0.3, swings.slice(0, 10))).toBe(null);
    expect(ivRank(0.3, Array(30).fill(0.2))).toBe(null);
    expect(ivRank(0, swings)).toBe(null);
  });

  it("says it in words", () => {
    expect(ivRankText(ivRank(0.46, swings)!)).toBe(
      "IV 46% · rank 90 of 100 · options look expensive: selling them pays more than usual",
    );
  });
});
