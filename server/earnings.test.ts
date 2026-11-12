import { describe, expect, it } from "vitest";
import {
  earningsTiming,
  handleEarningsRequest,
  parseEarnings,
} from "./earnings";

const seconds = (iso: string) => Date.parse(iso) / 1000;
// Thursday Nov 12 2026, 1 PM in New York.
const now = seconds("2026-11-12T18:00:00Z");

/** Yahoo's real answer on 11/12 (trimmed). */
const yahoo = {
  quoteResponse: {
    result: [
      {
        symbol: "AAPL",
        earningsTimestamp: seconds("2026-11-02T21:00:00Z"),
        earningsTimestampStart: seconds("2027-01-28T21:00:00Z"),
        isEarningsDateEstimate: true,
      },
      {
        symbol: "NVDA",
        earningsTimestamp: seconds("2026-11-17T21:00:00Z"),
        earningsTimestampStart: seconds("2026-11-17T21:00:00Z"),
        isEarningsDateEstimate: false,
      },
      {
        symbol: "WMT",
        earningsTimestamp: seconds("2026-11-19T13:30:00Z"),
        earningsTimestampStart: seconds("2026-11-19T13:30:00Z"),
        isEarningsDateEstimate: false,
      },
      { symbol: "SPY" },
    ],
  },
};

describe("earnings dates", () => {
  it("picks each stock's next report and skips funds", () => {
    expect(parseEarnings(yahoo, now)).toEqual([
      {
        symbol: "AAPL",
        time: seconds("2027-01-28T21:00:00Z"),
        timing: "unknown",
        estimated: true,
      },
      {
        symbol: "NVDA",
        time: seconds("2026-11-17T21:00:00Z"),
        timing: "after-close",
        estimated: false,
      },
      {
        symbol: "WMT",
        time: seconds("2026-11-19T13:30:00Z"),
        timing: "before-open",
        estimated: false,
      },
    ]);
  });

  it("keeps today's report all day, but drops yesterday's", () => {
    const reportedThisMorning = {
      quoteResponse: {
        result: [
          {
            symbol: "CSCO",
            earningsTimestamp: seconds("2026-11-12T12:00:00Z"),
          },
          { symbol: "DIS", earningsTimestamp: seconds("2026-11-11T21:00:00Z") },
        ],
      },
    };
    expect(
      parseEarnings(reportedThisMorning, now).map((date) => date.symbol),
    ).toEqual(["CSCO"]);
  });

  it("reads the time of day in New York, across daylight saving", () => {
    expect(earningsTiming(seconds("2026-07-20T12:00:00Z"), false)).toBe(
      "before-open",
    ); // 8:00 EDT
    expect(earningsTiming(seconds("2026-12-01T20:30:00Z"), false)).toBe(
      "during-market",
    ); // 3:30 EST
    expect(earningsTiming(seconds("2026-12-01T21:05:00Z"), false)).toBe(
      "after-close",
    ); // 4:05 EST
  });

  it("asks Yahoo once for uncached symbols and rejects bad tickers", async () => {
    const urls: string[] = [];
    const fetcher = async (url: string) => {
      urls.push(url);
      return yahoo;
    };
    const params = new URLSearchParams({ symbols: "NVDA,SPY" });
    const first = await handleEarningsRequest(params, fetcher, now * 1000);
    expect(first.body).toEqual({
      earnings: [expect.objectContaining({ symbol: "NVDA" })],
    });
    await handleEarningsRequest(params, fetcher, now * 1000 + 60_000);
    expect(urls).toHaveLength(1);
    const bad = await handleEarningsRequest(
      new URLSearchParams({ symbols: "NV DA" }),
      fetcher,
    );
    expect(bad.status).toBe(400);
  });
});
