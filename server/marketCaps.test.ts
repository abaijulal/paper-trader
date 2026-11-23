import { describe, expect, it } from "vitest";
import {
  handleMarketCapsRequest,
  parseMarketCaps,
  readCapSymbols,
} from "./marketCaps";

const yahoo = {
  quoteResponse: {
    result: [
      { symbol: "AAPL", marketCap: 4_978_000_000_000 },
      { symbol: "SPY", netAssets: 796_865_000_000 },
      { symbol: "ODD" },
    ],
  },
};

describe("market caps", () => {
  it("reads market value for stocks and total assets for funds", () => {
    expect(parseMarketCaps(yahoo)).toEqual({
      AAPL: 4_978_000_000_000,
      SPY: 796_865_000_000,
    });
    expect(parseMarketCaps({ nonsense: true })).toEqual({});
  });

  it("checks the symbols asked for", () => {
    expect(
      readCapSymbols(new URLSearchParams("symbols=aapl, spy,AAPL")),
    ).toEqual(["AAPL", "SPY"]);
    expect(() => readCapSymbols(new URLSearchParams("symbols="))).toThrow();
    expect(() =>
      readCapSymbols(new URLSearchParams("symbols=AAPL,<b>")),
    ).toThrow();
  });

  it("asks Yahoo only for symbols it hasn't kept", async () => {
    const asked: string[] = [];
    const fetcher = async (url: string) => {
      asked.push(url);
      return yahoo;
    };
    const first = await handleMarketCapsRequest(
      new URLSearchParams("symbols=AAPL,SPY,ODD"),
      fetcher,
      1_000,
    );
    expect(first).toEqual({
      status: 200,
      body: { caps: { AAPL: 4_978_000_000_000, SPY: 796_865_000_000 } },
    });
    await handleMarketCapsRequest(
      new URLSearchParams("symbols=AAPL,ODD"),
      fetcher,
      2_000,
    );
    expect(asked).toHaveLength(1);
  });

  it("explains a bad request", async () => {
    const result = await handleMarketCapsRequest(new URLSearchParams(""));
    expect(result.status).toBe(400);
  });
});
