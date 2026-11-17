import { describe, expect, it } from "vitest";
import { handleMoversRequest, parseMovers } from "./movers";

/** A screener reply shaped like Yahoo's, holding the given quotes. */
const reply = (quotes: object[]) => ({
  finance: { result: [{ title: "Day Gainers", quotes }] },
});

const smmt = {
  symbol: "SMMT",
  shortName: "Summit Therapeutics Inc.",
  quoteType: "EQUITY",
  regularMarketPrice: 11.82,
  regularMarketChange: -2.33,
  regularMarketChangePercent: -16.4664,
  regularMarketVolume: 24430590,
  averageDailyVolume3Month: 6175434,
  marketCap: 9453209600,
};

describe("movers", () => {
  it("reads a stock's price, move, and volume", () => {
    expect(parseMovers(reply([smmt]))).toEqual([
      {
        symbol: "SMMT",
        name: "Summit Therapeutics Inc.",
        price: 11.82,
        change: -2.33,
        changePercent: -16.4664,
        volume: 24430590,
        averageVolume: 6175434,
        marketCap: 9453209600,
      },
    ]);
  });

  it("leaves out funds and quotes missing a price", () => {
    const fund = { ...smmt, symbol: "XYZ", quoteType: "ETF" };
    const noPrice = { ...smmt, symbol: "ABC", regularMarketPrice: undefined };
    expect(
      parseMovers(reply([fund, noPrice, smmt])).map((m) => m.symbol),
    ).toEqual(["SMMT"]);
  });

  it("falls back to the symbol for a name and null for missing extras", () => {
    const bare = {
      ...smmt,
      shortName: undefined,
      averageDailyVolume3Month: undefined,
      marketCap: undefined,
    };
    expect(parseMovers(reply([bare]))[0]).toMatchObject({
      name: "SMMT",
      averageVolume: null,
      marketCap: null,
    });
  });

  it("rejects a reply it doesn't recognize", () => {
    expect(() => parseMovers({ error: "nope" })).toThrow(
      "Unexpected screener response",
    );
  });

  it("returns all three lists, and an empty one when only it fails", async () => {
    const result = await handleMoversRequest(async (url) => {
      if (url.includes("day_losers")) throw new Error("down");
      return reply([smmt]);
    });
    expect(result.status).toBe(200);
    const body = result.body as Record<string, unknown[]>;
    expect(body.gainers).toHaveLength(1);
    expect(body.losers).toEqual([]);
    expect(body.active).toHaveLength(1);
  });

  it("reports an error when every list fails", async () => {
    const result = await handleMoversRequest(async () => {
      throw new Error("down");
    });
    expect(result.status).toBeGreaterThanOrEqual(500);
  });
});
