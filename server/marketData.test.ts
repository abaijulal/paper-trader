import { describe, expect, it } from "vitest";
import {
  handleChartRequest,
  handleQuotesRequest,
  parseChart,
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
