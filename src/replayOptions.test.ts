import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { replaySummary, startReplay, stepReplay } from "./replay";
import {
  fridayOf,
  replayContract,
  replayOptionTrade,
  replayPnl,
  replayPremium,
  replayPrices,
  replayStrikes,
  replayVolatility,
  strikeStep,
} from "./replayOptions";

// Thu Nov 12 2026, 9:30 AM, as exchange-local seconds.
const OPEN = Date.UTC(2026, 10, 12, 9, 30) / 1000;
const candle = (time: number, close: number): Candle => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1000,
});
/** A replayed Thursday of 5-minute candles closing at the given prices. */
const session = (closes: number[]) =>
  startReplay(
    "AAPL",
    "2026-11-12",
    closes.map((close, index) => candle(OPEN + index * 300, close)),
  );

describe("options in replay", () => {
  it("spaces strikes by the stock's price", () => {
    expect([10, 60, 150, 350].map(strikeStep)).toEqual([0.5, 1, 2.5, 5]);
  });

  it("expires on the Friday of the replayed week", () => {
    const friday = Date.UTC(2026, 10, 13) / 1000;
    expect(fridayOf("2026-11-12")).toBe(friday);
    expect(fridayOf("2026-11-13")).toBe(friday);
    expect(fridayOf("2026-11-09")).toBe(friday);
  });

  it("offers strikes around the opening price", () => {
    expect(replayStrikes(session([351, 352]))).toEqual([
      335, 340, 345, 350, 355, 360, 365,
    ]);
  });

  it("names the contract like a real one", () => {
    expect(replayContract(session([351]), "call", 350)).toEqual({
      contractSymbol: "AAPL261113C00350000",
      type: "call",
      strike: 350,
      expiration: Date.UTC(2026, 10, 13) / 1000,
    });
  });

  it("assumes 30% volatility without enough history", () => {
    expect(replayVolatility(session([351, 352]))).toBe(0.3);
  });

  it("prices a call higher as the stock rises and a put lower", () => {
    const replay = session([350, 355]);
    const call = replayContract(replay, "call", 350);
    const put = replayContract(replay, "put", 350);
    const [first, second] = replay.candles;
    expect(replayPremium(call, second, 0.3)).toBeGreaterThan(
      replayPremium(call, first, 0.3),
    );
    expect(replayPremium(put, second, 0.3)).toBeLessThan(
      replayPremium(put, first, 0.3),
    );
  });

  it("is worth only what it's in the money by at the Friday close", () => {
    const replay = session([350]);
    const call = replayContract(replay, "call", 350);
    const atClose = candle(Date.UTC(2026, 10, 13, 16, 0) / 1000, 356);
    expect(replayPremium(call, atClose, 0.3)).toBe(6);
    expect(replayPremium(call, { ...atClose, close: 340 }, 0.3)).toBe(0);
  });

  it("counts a bought call's gain in the practice balance", () => {
    let replay = session([350, 356]);
    const call = replayContract(replay, "call", 350);
    replay = replayOptionTrade(replay, call, "buy", 2);
    const paid = replay.account.trades[0].price;
    expect(replay.account.cash).toBeCloseTo(100_000 - paid * 200, 2);
    expect(replayPnl(replay)).toBeCloseTo(0, 2);

    replay = stepReplay(replay).session;
    const mark = replayPrices(replay)[call.contractSymbol];
    expect(mark).toBeGreaterThan(paid);
    expect(replayPnl(replay)).toBeCloseTo((mark - paid) * 200, 2);
    expect(replaySummary(replay, replayPrices(replay)).pnl).toBeCloseTo(
      replayPnl(replay),
      2,
    );
  });

  it("lets a sold put be bought back for a realized result", () => {
    let replay = session([350, 356]);
    const put = replayContract(replay, "put", 350);
    replay = replayOptionTrade(replay, put, "sell", 1);
    expect(replay.account.options[put.contractSymbol].quantity).toBe(-1);
    replay = stepReplay(replay).session;
    replay = replayOptionTrade(replay, put, "buy", 1);
    expect(replay.account.options).toEqual({});
    // The stock rose, so the put got cheaper and the seller kept the difference.
    expect(replay.account.trades[0].realizedPnl).toBeGreaterThan(0);
  });

  it("refuses an option that's worth nothing", () => {
    const replay = startReplay("AAPL", "2026-11-13", [
      candle(Date.UTC(2026, 10, 13, 15, 55) / 1000, 350),
    ]);
    const farCall = replayContract(replay, "call", 400);
    expect(() => replayOptionTrade(replay, farCall, "buy", 1)).toThrow(
      "That option is worth $0.00 right now. Pick a strike nearer the price.",
    );
  });
});
