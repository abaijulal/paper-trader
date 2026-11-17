import { describe, expect, it } from "vitest";
import { expectedMove, moveText, pickExpiration } from "./expectedMove";
import type { OptionChain, OptionQuote } from "./marketApi";

const FRI = Date.UTC(2026, 10, 20) / 1000;

const quote = (
  type: "call" | "put",
  strike: number,
  bid: number,
  ask: number,
): OptionQuote => ({
  contractSymbol: `NVDA261120${type === "call" ? "C" : "P"}${strike}`,
  type,
  strike,
  expiration: FRI,
  bid,
  ask,
  last: 0,
  volume: null,
  openInterest: null,
  impliedVolatility: null,
  inTheMoney: false,
  greeks: null,
});

const chain = (spot: number, calls: OptionQuote[], puts: OptionQuote[]) =>
  ({
    symbol: "NVDA",
    underlyingPrice: spot,
    marketOpen: true,
    expirations: [FRI],
    expiration: FRI,
    calls,
    puts,
    source: "live",
  }) as OptionChain;

describe("expected move", () => {
  it("adds the at-the-money call and put", () => {
    const move = expectedMove(
      chain(
        154,
        [quote("call", 150, 7, 7.2), quote("call", 155, 4.4, 4.6)],
        [quote("put", 150, 3, 3.2), quote("put", 155, 5.4, 5.6)],
      ),
    );
    // 155 is nearest 154: call 4.50 + put 5.50 = 10.
    expect(move).toMatchObject({
      strike: 155,
      move: 10,
      low: 144,
      high: 164,
    });
    expect(move!.fraction).toBeCloseTo(10 / 154, 6);
    expect(moveText(move!)).toBe("±$10.00 (6.5%): $144.00 to $164.00");
  });

  it("skips a strike missing a call or put price", () => {
    const move = expectedMove(
      chain(
        154,
        [quote("call", 155, 0, 0), quote("call", 150, 7, 7.2)],
        [quote("put", 155, 5.4, 5.6), quote("put", 150, 3, 3.2)],
      ),
    );
    expect(move?.strike).toBe(150);
  });

  it("is null without any pair of prices", () => {
    expect(expectedMove(chain(154, [quote("call", 150, 7, 7.2)], []))).toBe(
      null,
    );
  });

  it("measures to the first expiration after a report", () => {
    const tue = Date.UTC(2026, 10, 17) / 1000;
    const wed = Date.UTC(2026, 10, 18) / 1000;
    // NVDA reports Tue Nov 17 after the close, 4:20 PM New York.
    const report = Date.UTC(2026, 10, 17, 21, 20) / 1000;
    expect(pickExpiration([FRI, wed, tue], tue, report)).toBe(wed);
  });

  it("otherwise skips expirations a day or less away", () => {
    const now = Date.UTC(2026, 10, 17, 15) / 1000;
    const today = Date.UTC(2026, 10, 17) / 1000;
    const tomorrow = Date.UTC(2026, 10, 18) / 1000;
    const thursday = Date.UTC(2026, 10, 19) / 1000;
    expect(pickExpiration([today, tomorrow, thursday, FRI], now)).toBe(
      thursday,
    );
    expect(pickExpiration([today], now)).toBeNull();
  });
});
