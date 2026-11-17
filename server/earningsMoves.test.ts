import { describe, expect, it } from "vitest";
import {
  earningsMoves,
  handleEarningsMovesRequest,
  parseReportTimes,
} from "./earningsMoves";
import type { Candle } from "./marketData";

/** A daily candle for a YYYY-MM-DD, closing at `close`. */
const day = (date: string, close: number): Candle => ({
  time: Date.parse(`${date}T00:00:00Z`) / 1000,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1,
});

const candles = [
  day("2025-11-18", 100),
  day("2025-11-19", 110),
  day("2025-11-20", 99),
  day("2025-11-21", 101),
];

/** 4:20 PM New York on Nov 19 (EST, UTC−5). */
const afterClose = Date.UTC(2025, 10, 19, 21, 20) / 1000;
/** 7:00 AM New York on Nov 19. */
const beforeOpen = Date.UTC(2025, 10, 19, 12, 0) / 1000;

describe("past earnings moves", () => {
  it("measures an after-close report on the next day", () => {
    expect(earningsMoves([afterClose], candles)).toEqual([
      {
        reportedAt: afterClose,
        reactionDate: "2025-11-20",
        before: 110,
        after: 99,
        change: -0.1,
      },
    ]);
  });

  it("measures a before-open report on the same day", () => {
    const [move] = earningsMoves([beforeOpen], candles);
    expect(move).toMatchObject({
      reactionDate: "2025-11-19",
      before: 100,
      after: 110,
    });
    expect(move.change).toBeCloseTo(0.1, 10);
  });

  it("skips reports without candles on both sides", () => {
    const tooEarly = Date.UTC(2025, 10, 17, 21) / 1000;
    const tooLate = Date.UTC(2025, 10, 21, 21) / 1000;
    expect(earningsMoves([tooEarly, tooLate], candles)).toEqual([]);
  });

  it("reads the past report times and drops the next, upcoming one", () => {
    const reply = {
      quoteSummary: {
        result: [
          {
            earnings: {
              earningsChart: {
                quarterly: [
                  { reportedDate: { raw: 100 } },
                  { reportedDate: { raw: 200 } },
                  { reportedDate: { raw: 900 } },
                  {},
                ],
              },
            },
          },
        ],
      },
    };
    expect(parseReportTimes(reply, 500)).toEqual([100, 200]);
    expect(parseReportTimes({}, 500)).toEqual([]);
  });

  it("averages the size of the moves, ignoring direction", async () => {
    const summary = {
      quoteSummary: {
        result: [
          {
            earnings: {
              earningsChart: {
                quarterly: [
                  { reportedDate: { raw: afterClose } },
                  { reportedDate: { raw: beforeOpen - 86_400 } },
                ],
              },
            },
          },
        ],
      },
    };
    const chart = {
      chart: {
        result: [
          {
            meta: { symbol: "NVDA", gmtoffset: 0, regularMarketPrice: 101 },
            timestamp: candles.map((candle) => candle.time),
            indicators: {
              quote: [
                {
                  open: candles.map((c) => c.close),
                  high: candles.map((c) => c.close),
                  low: candles.map((c) => c.close),
                  close: candles.map((c) => c.close),
                  volume: candles.map(() => 1),
                },
              ],
            },
          },
        ],
      },
    };
    const result = await handleEarningsMovesRequest(
      new URLSearchParams({ symbol: "NVDA" }),
      async () => summary,
      async () => chart,
      Date.UTC(2025, 11, 1),
    );
    const body = result.body as { moves: unknown[]; averageAbs: number };
    // −10% after Nov 19's close. The Nov 18 before-open report would be
    // measured against Nov 17, which isn't in the candles, so it's skipped.
    expect(body.moves).toHaveLength(1);
    expect(body.averageAbs).toBeCloseTo(0.1, 10);
  });
});
