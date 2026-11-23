import { describe, expect, it } from "vitest";
import type { OptionChain, OptionQuote } from "./marketApi";
import { unusualActivity, unusualText } from "./unusualOptions";

// Tue Nov 17 2026, noon UTC; the test chains expire Fri Nov 20.
const NOW = Date.UTC(2026, 10, 17, 17) / 1000;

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
  it("flags contracts trading at least twice their open interest, biggest first", () => {
    const found = unusualActivity(
      chain(
        [
          quote(350, 12_400, 3_100),
          quote(355, 800, 900),
          // 1.5× its open interest: busy, but not unusual enough.
          quote(357.5, 9_000, 6_000),
          quote(360, 2_000, 0),
        ],
        [quote(340, 5_000, 1_000, "put")],
      ),
      NOW,
    );
    expect(found.map((item) => [item.quote.strike, item.ratio])).toEqual([
      [350, 4],
      [340, 5],
      [360, 2000],
    ]);
  });

  it("ignores small trades and chains without volume", () => {
    expect(unusualActivity(chain([quote(350, 300, 10)]), NOW)).toEqual([]);
    expect(unusualActivity(chain([quote(350, null, null)]), NOW)).toEqual([]);
  });

  it("describes the volume against what was open", () => {
    const [big, fresh] = unusualActivity(
      chain([quote(350, 12_400, 3_100), quote(360, 850, 0)]),
      NOW,
    );
    expect(unusualText(big)).toBe("12K traded today vs 3.1K open (4.0×)");
    expect(unusualText(fresh)).toBe(
      "850 traded today, none open before (all new)",
    );
  });

  it("leaves out contracts that expire today or tomorrow", () => {
    const busy = chain([quote(350, 12_400, 100)]);
    const expiring = (day: number) => ({
      ...busy,
      expiration: Date.UTC(2026, 10, day) / 1000,
    });
    expect(unusualActivity(expiring(17), NOW)).toEqual([]);
    expect(unusualActivity(expiring(18), NOW)).toEqual([]);
    // Two days out counts again.
    expect(unusualActivity(expiring(19), NOW)).toHaveLength(1);
  });

  it("needs a bigger share in a busy fund's chain, like SPY's", () => {
    // 200,000 traded at this expiration, so 2% is 4,000: a 1,500-contract
    // trade at 10× its open interest is ordinary for a fund.
    const busy = chain([
      quote(500, 1_500, 150),
      quote(505, 6_000, 1_000),
      quote(510, 192_500, 500_000),
    ]);
    const strikes = (found: ReturnType<typeof unusualActivity>) =>
      found.map((item) => item.quote.strike);
    expect(strikes(unusualActivity({ ...busy, isFund: true }, NOW))).toEqual([
      505,
    ]);
    // A stock with the same trades keeps the plain rule.
    expect(strikes(unusualActivity(busy, NOW))).toEqual([505, 500]);
  });
});
