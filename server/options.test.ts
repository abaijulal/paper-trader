import { describe, expect, it } from "vitest";
import {
  contractSymbol,
  handleOptionsRequest,
  type OptionChain,
  parseYahooChain,
  upcomingFridays,
} from "./options";

const OCT_30 = Date.UTC(2026, 9, 30) / 1000;

const yahooOptions = {
  optionChain: {
    result: [
      {
        underlyingSymbol: "AAPL",
        expirationDates: [OCT_30],
        quote: { regularMarketPrice: 344, marketState: "REGULAR" },
        options: [
          {
            expirationDate: OCT_30,
            calls: [
              {
                contractSymbol: "AAPL261030C00345000",
                strike: 345,
                bid: 2.1,
                ask: 2.2,
                lastPrice: 2.15,
                volume: 100,
                openInterest: 50,
                impliedVolatility: 0.25,
                inTheMoney: false,
                expiration: OCT_30,
              },
            ],
            puts: [
              {
                contractSymbol: "AAPL261030P00345000",
                strike: 345,
                impliedVolatility: 0.00001,
                expiration: OCT_30,
              },
            ],
          },
        ],
      },
    ],
  },
};

const dailyChart = {
  chart: {
    result: [
      {
        meta: {
          symbol: "AAPL",
          regularMarketPrice: 100,
          gmtoffset: 0,
        },
        timestamp: [1, 2, 3, 4],
        indicators: {
          quote: [
            {
              open: [100, 101, 99, 100],
              high: [101, 102, 100, 101],
              low: [99, 100, 98, 99],
              close: [100, 102, 99, 100],
              volume: [1, 1, 1, 1],
            },
          ],
        },
      },
    ],
  },
};

describe("option chains", () => {
  it("reads Yahoo's chain and adds Greeks where volatility is known", () => {
    const chain = parseYahooChain(yahooOptions, OCT_30 - 86400);
    expect(chain.source).toBe("live");
    expect(chain.calls[0]).toMatchObject({ bid: 2.1, ask: 2.2, volume: 100 });
    expect(chain.calls[0].greeks?.delta).toBeGreaterThan(0.3);
    // Yahoo's near-zero volatility means "unknown", so no Greeks.
    expect(chain.puts[0].greeks).toBeNull();
    expect(chain.puts[0].bid).toBe(0);
  });

  it("marks a fund (Yahoo's ETF type) so unusual activity can treat it differently", () => {
    expect(parseYahooChain(yahooOptions, OCT_30 - 86400).isFund).toBe(false);
    const fund = JSON.parse(JSON.stringify(yahooOptions));
    fund.optionChain.result[0].quote.quoteType = "ETF";
    expect(parseYahooChain(fund, OCT_30 - 86400).isFund).toBe(true);
  });

  it("names contracts the standard way", () => {
    expect(contractSymbol("AAPL", OCT_30, "call", 345)).toBe(
      "AAPL261030C00345000",
    );
    expect(contractSymbol("F", OCT_30, "put", 12.5)).toBe("F261030P00012500");
  });

  it("lists Fridays, skipping one that already closed", () => {
    const fridayEvening = OCT_30 + 22 * 3600;
    expect(upcomingFridays(fridayEvening, 2)).toEqual([
      OCT_30 + 7 * 86400,
      OCT_30 + 14 * 86400,
    ]);
    expect(upcomingFridays(OCT_30 - 2 * 86400, 1)).toEqual([OCT_30]);
  });

  it("falls back to estimated prices when Yahoo refuses", async () => {
    const result = await handleOptionsRequest(
      new URLSearchParams({ symbol: "AAPL" }),
      {
        yahooOptions: async () => {
          throw new Error("Invalid crumb");
        },
        json: async () => dailyChart,
      },
    );
    const chain = result.body as OptionChain;
    expect(result.status).toBe(200);
    expect(chain.source).toBe("estimated");
    expect(chain.calls.length).toBeGreaterThan(10);
    // Every estimated quote has a positive ask and a bid at or below it.
    for (const quote of [...chain.calls, ...chain.puts]) {
      expect(quote.ask).toBeGreaterThan(0);
      expect(quote.bid).toBeLessThanOrEqual(quote.ask);
    }
  });

  it("doesn't estimate options for a stock that has none", async () => {
    const result = await handleOptionsRequest(
      new URLSearchParams({ symbol: "^GSPC" }),
      {
        yahooOptions: async () => ({
          optionChain: {
            result: [
              {
                underlyingSymbol: "^GSPC",
                expirationDates: [],
                quote: { regularMarketPrice: 7000 },
                options: [],
              },
            ],
          },
        }),
        json: async () => dailyChart,
      },
    );
    expect(result).toEqual({
      status: 404,
      body: { error: "^GSPC has no listed options." },
    });
  });
});
