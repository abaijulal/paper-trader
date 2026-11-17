import { describe, expect, it } from "vitest";
import type { OptionChain, OptionQuote } from "./marketApi";
import { unusualActivity, unusualText } from "./unusualOptions";

const quote = (
  strike: number,
  volume: number | null,
  openInterest: number | null,
  type: "call" | "put" = "call",
): OptionQuote => ({
  contractSymbol: `AAPL261120${type === "call" ? "C" : "P"}${String(strike * 1000).padStart(8, "0")}`,
  type,
  strike,
  expiration: Date.UTC(2026, 10, 20) / 1000,
  bid: 1,
  ask: 1.1,
  last: 1.05,
  volume,
  openInterest,
  impliedVolatility: 0.3,
  inTheMoney: false,
  greeks: null,
});

const chain = (
  calls: OptionQuote[],
  puts: OptionQuote[] = [],
): OptionChain => ({
  symbol: "AAPL",
  underlyingPrice: 350,
  marketOpen: true,
  expirations: [],
  expiration: Date.UTC(2026, 10, 20) / 1000,
  calls,
  puts,
  source: "live",
});

describe("unusual options activity", () => {
  it("flags contracts trading more than their open interest, biggest first", () => {
    const found = unusualActivity(
      chain(
        [quote(350, 12_400, 3_100), quote(355, 800, 900), quote(360, 2_000, 0)],
        [quote(340, 5_000, 1_000, "put")],
      ),
    );
    expect(found.map((item) => [item.quote.strike, item.ratio])).toEqual([
      [350, 4],
      [340, 5],
      [360, 2000],
    ]);
  });

  it("ignores small trades and chains without volume", () => {
    expect(unusualActivity(chain([quote(350, 300, 10)]))).toEqual([]);
    expect(unusualActivity(chain([quote(350, null, null)]))).toEqual([]);
  });

  it("describes the volume against what was open", () => {
    const [big, fresh] = unusualActivity(
      chain([quote(350, 12_400, 3_100), quote(360, 850, 0)]),
    );
    expect(unusualText(big)).toBe("12K traded today vs 3.1K open (4.0×)");
    expect(unusualText(fresh)).toBe(
      "850 traded today, none open before (all new)",
    );
  });
});
