import { describe, expect, it } from "vitest";
import {
  alignNewest,
  handleChartRequest,
  handleQuotesRequest,
  parseChart,
  previousSessionClose,
  readReplaySpan,
} from "./marketData";

const yahooReply = {
  chart: {
    result: [
      {
        meta: {
          symbol: "AAPL",
          longName: "Apple Inc.",
          currency: "USD",
          regularMarketPrice: 101,
          chartPreviousClose: 99,
          gmtoffset: -14400,
          currentTradingPeriod: { regular: { start: 1000, end: 2000 } },
        },
        timestamp: [1000, 1060, 1120],
        indicators: {
          quote: [
            {
              open: [100, null, 100.5],
              high: [100.5, null, 100.8],
              low: [99.5, null, 100.2],
              close: [100.2, null, 100.6],
              volume: [500, null, 300],
            },
          ],
        },
      },
    ],
  },
};

describe("market data", () => {
  it("turns Yahoo's reply into candles, skipping empty minutes", () => {
    const data = parseChart(yahooReply, 1500);
    expect(data.name).toBe("Apple Inc.");
    expect(data.marketOpen).toBe(true);
    expect(data.candles.map((candle) => candle.time)).toEqual([
      1000 - 14400,
      1120 - 14400,
    ]);
  });

  it("measures today's change from yesterday's close, not the start of a long chart", () => {
    // The bug this caught: on 5-day or 1-year charts, "today" was measured
    // from the first candle's previous close, days or months back.
    const day = 86_400;
    const reply = JSON.parse(JSON.stringify(yahooReply)) as typeof yahooReply;
    const result = reply.chart.result[0];
    result.meta.chartPreviousClose = 50; // a year ago
    result.timestamp = [
      100 * day,
      101 * day,
      102 * day + 3600,
      102 * day + 7200,
    ];
    result.meta.gmtoffset = 0;
    result.indicators.quote[0] = {
      open: [60, 70, 80, 81],
      high: [61, 71, 81, 82],
      low: [59, 69, 79, 80],
      close: [60, 70, 80, 81],
      volume: [1, 1, 1, 1],
    };
    expect(parseChart(reply, 0).previousClose).toBe(70);
    // A chart of only today still uses Yahoo's previous close.
    expect(parseChart(yahooReply, 1500).previousClose).toBe(99);
    expect(previousSessionClose([])).toBeUndefined();
  });

  it("stretches the newest candle to the live price", () => {
    const latest = parseChart(yahooReply, 1500).candles[1];
    expect(latest.close).toBe(101);
    expect(latest.high).toBe(101);
  });

  it("says the market is closed outside regular hours", () => {
    expect(parseChart(yahooReply, 2500).marketOpen).toBe(false);
  });

  it("explains an unknown symbol", async () => {
    const result = await handleChartRequest(
      new URLSearchParams({ symbol: "zzzzzz" }),
      async () => ({ chart: { result: null } }),
    );
    expect(result).toEqual({
      status: 404,
      body: { error: "No stock found with that symbol." },
    });
  });

  it("rejects a symbol that isn't a ticker before calling the market", async () => {
    let called = false;
    const result = await handleChartRequest(
      new URLSearchParams({ symbol: "../etc" }),
      async () => {
        called = true;
        return {};
      },
    );
    expect(result.status).toBe(400);
    expect(called).toBe(false);
  });
});

describe("quotes for several symbols", () => {
  it("leaves out a symbol that fails instead of failing them all", async () => {
    const result = await handleQuotesRequest(
      new URLSearchParams({ symbols: "AAPL,ZZZZZZ" }),
      async (url) =>
        url.includes("AAPL") ? yahooReply : { chart: { result: null } },
    );
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      quotes: [{ symbol: "AAPL", price: 101 }],
    });
    expect(result.body).not.toHaveProperty("quotes.0.candles");
  });

  it("refuses too many symbols", async () => {
    const symbols = Array.from({ length: 21 }, (_, index) => `S${index}`).join(
      ",",
    );
    const result = await handleQuotesRequest(new URLSearchParams({ symbols }));
    expect(result.status).toBe(400);
  });
});

describe("replay dates", () => {
  const now = Date.UTC(2026, 9, 26, 16) / 1000;
  const params = (date: string) => new URLSearchParams({ date });

  it("fetches the chosen day plus a few days before it", () => {
    const span = readReplaySpan(params("2026-10-23"), "1m", now);
    expect(span?.period1).toBe(Date.UTC(2026, 9, 19) / 1000);
    expect(span?.period2).toBe(Date.UTC(2026, 9, 24, 6) / 1000);
  });

  it("explains how far back each candle size goes", () => {
    expect(() => readReplaySpan(params("2026-09-01"), "1m", now)).toThrow(
      "1m candles only go back 30 days.",
    );
    expect(readReplaySpan(params("2026-09-01"), "5m", now)).not.toBeNull();
  });

  it("refuses future days, bad dates, and daily candles", () => {
    expect(() => readReplaySpan(params("2026-11-02"), "1m", now)).toThrow(
      "Pick a day in the past.",
    );
    expect(() => readReplaySpan(params("Oct 23"), "1m", now)).toThrow(
      "Pick a date like",
    );
    expect(() => readReplaySpan(params("2026-10-23"), "1D", now)).toThrow(
      "Replay works with 1m, 5m, or 15m candles.",
    );
  });

  it("leaves live charts alone when no date is given", () => {
    expect(readReplaySpan(new URLSearchParams(), "1m", now)).toBeNull();
  });
});

describe("alignNewest", () => {
  it("is applied when parsing, so the live candle lands on its minute", () => {
    const live = JSON.parse(JSON.stringify(yahooReply)) as typeof yahooReply;
    const result = live.chart.result[0];
    result.timestamp = [1000, 1060, 1120, 1223];
    result.indicators.quote[0] = {
      open: [100, 100.1, 100.5, 100.7],
      high: [100.5, 100.3, 100.8, 100.7],
      low: [99.5, 100, 100.2, 100.7],
      close: [100.2, 100.2, 100.6, 100.7],
      volume: [500, 400, 300, 0],
    };
    const times = parseChart(live, 1500).candles.map((c) => c.time + 14_400);
    expect(times).toEqual([1000, 1060, 1120, 1180]);
  });

  const candle = (time: number, close = 100, volume = 10) => ({
    time,
    open: close,
    high: close,
    low: close,
    close,
    volume,
  });

  it("snaps the live 1-minute candle's seconds back to its minute (the flat-dash bug)", () => {
    const candles = [candle(60), candle(120), candle(180), candle(283, 101, 0)];
    alignNewest(candles);
    expect(candles.map((c) => c.time)).toEqual([60, 120, 180, 240]);
  });

  it("snaps 5-minute and daily candles the same way", () => {
    const five = [candle(0), candle(300), candle(600), candle(1010)];
    alignNewest(five);
    expect(five[3].time).toBe(900);
    const day = 86_400;
    // Friday, then Monday afternoon: three days on, at the daily stamp.
    const daily = [
      candle(0),
      candle(day),
      candle(2 * day),
      candle(5 * day + 15_000),
    ];
    alignNewest(daily);
    expect(daily[3].time).toBe(5 * day);
  });

  it("folds a live point inside the previous candle's span into it", () => {
    const hourly = [
      candle(0),
      candle(3600),
      candle(7200, 100, 50),
      candle(9000, 103, 0),
    ];
    alignNewest(hourly);
    expect(hourly).toHaveLength(3);
    expect(hourly[2]).toEqual({
      time: 7200,
      open: 100,
      high: 103,
      low: 100,
      close: 103,
      volume: 50,
    });
  });

  it("leaves candles already on the grid alone", () => {
    const candles = [candle(60), candle(120), candle(180), candle(240)];
    alignNewest(candles);
    expect(candles.map((c) => c.time)).toEqual([60, 120, 180, 240]);
  });
});
