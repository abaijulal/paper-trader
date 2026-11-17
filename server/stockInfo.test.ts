import { describe, expect, it } from "vitest";
import { handleStockInfoRequest, parseStockInfo, shorten } from "./stockInfo";

/** A trimmed quoteSummary reply for Apple, shaped like Yahoo's. */
const apple = {
  quoteSummary: {
    result: [
      {
        assetProfile: {
          sector: "Technology",
          industry: "Consumer Electronics",
          website: "https://www.apple.com",
          fullTimeEmployees: 167000,
          city: "Cupertino",
          country: "United States",
          longBusinessSummary: "Apple Inc. designs smartphones.",
        },
        summaryDetail: {
          marketCap: { raw: 5117071851520 },
          trailingPE: { raw: 39.21 },
          forwardPE: { raw: 33.31 },
          dividendYield: { raw: 0.0031 },
          fiftyTwoWeekHigh: { raw: 360.83 },
          fiftyTwoWeekLow: { raw: 243.42 },
          averageVolume: { raw: 42882731 },
          beta: { raw: 1.089 },
        },
        price: { longName: "Apple Inc.", quoteType: "EQUITY" },
        defaultKeyStatistics: { shortPercentOfFloat: { raw: 0.01 } },
      },
    ],
    error: null,
  },
};

/** A fund: no sector, total assets instead of market cap, "yield" instead of dividend yield. */
const spy = {
  quoteSummary: {
    result: [
      {
        assetProfile: { longBusinessSummary: "The trust holds the index." },
        summaryDetail: {
          totalAssets: { raw: 796865200128 },
          yield: { raw: 0.01 },
          fiftyTwoWeekHigh: { raw: 781.62 },
          fiftyTwoWeekLow: { raw: 629.28 },
        },
        price: { longName: "SPDR S&P 500 ETF Trust", quoteType: "ETF" },
        defaultKeyStatistics: {},
      },
    ],
    error: null,
  },
};

describe("stock info", () => {
  it("reads a company's profile and key numbers", () => {
    expect(parseStockInfo(apple, "AAPL")).toEqual({
      symbol: "AAPL",
      name: "Apple Inc.",
      kind: "Stock",
      sector: "Technology",
      industry: "Consumer Electronics",
      summary: "Apple Inc. designs smartphones.",
      website: "https://www.apple.com",
      employees: 167000,
      place: "Cupertino, United States",
      marketCap: 5117071851520,
      isFundAssets: false,
      trailingPE: 39.21,
      forwardPE: 33.31,
      dividendYield: 0.0031,
      fiftyTwoWeekHigh: 360.83,
      fiftyTwoWeekLow: 243.42,
      averageVolume: 42882731,
      beta: 1.089,
      shortPercentOfFloat: 0.01,
    });
  });

  it("reads a fund, using its total assets and yield", () => {
    expect(parseStockInfo(spy, "SPY")).toMatchObject({
      kind: "Fund",
      sector: null,
      marketCap: 796865200128,
      isFundAssets: true,
      dividendYield: 0.01,
      trailingPE: null,
      place: null,
    });
  });

  it("drops a website that isn't https", () => {
    const plain = JSON.parse(JSON.stringify(apple));
    plain.quoteSummary.result[0].assetProfile.website = "http://apple.com";
    expect(parseStockInfo(plain, "AAPL").website).toBeNull();
  });

  it("says when Yahoo doesn't know the ticker", async () => {
    const result = await handleStockInfoRequest(
      new URLSearchParams({ symbol: "ZZZZQ" }),
      async () => ({
        quoteSummary: { result: null, error: { code: "Not Found" } },
      }),
    );
    expect(result).toEqual({
      status: 404,
      body: { error: "No company found for ZZZZQ." },
    });
  });

  it("asks once, then answers from memory for a while", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls++;
      return apple;
    };
    const params = new URLSearchParams({ symbol: "MSFT" });
    await handleStockInfoRequest(params, fetcher, 1_000);
    const again = await handleStockInfoRequest(params, fetcher, 2_000);
    expect(calls).toBe(1);
    expect(again.status).toBe(200);
  });

  it("shortens a long description at a sentence", () => {
    const text = `${"A".repeat(400)}. ${"B".repeat(400)}.`;
    expect(shorten(text)).toBe(`${"A".repeat(400)}.`);
    expect(shorten("short")).toBe("short");
  });
});
