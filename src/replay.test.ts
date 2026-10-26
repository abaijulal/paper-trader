import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import {
  pricePath,
  replaySummary,
  replayTrade,
  startReplay,
  stepReplay,
} from "./replay";

const DAY = 86400;
// Thu Oct 22 and Fri Oct 23 2026, 9:30 local.
const THU = Date.UTC(2026, 9, 22, 9, 30) / 1000;
const FRI = THU + DAY;

function candle(
  time: number,
  open: number,
  high: number,
  low: number,
  close: number,
): Candle {
  return { time, open, high, low, close, volume: 1000 };
}

const candles = [
  candle(THU, 100, 101, 99, 100),
  candle(FRI, 100, 101, 99, 100),
  candle(FRI + 60, 100, 102, 99.5, 101.5),
  candle(FRI + 120, 101.5, 101.6, 96, 97),
  // A stray candle from a later day, which replay drops.
  candle(FRI + 3 * DAY, 200, 200, 200, 200),
];

describe("bar replay", () => {
  it("starts at the replayed day's open, hiding later days", () => {
    const session = startReplay("AAPL", "2026-10-23", candles);
    expect(session.cursor).toBe(1);
    expect(session.candles).toHaveLength(4);
  });

  it("refuses a day the market was closed", () => {
    expect(() => startReplay("AAPL", "2026-10-24", candles)).toThrow(
      "The market wasn't open on 2026-10-24",
    );
  });

  it("trades at the current candle's close and shows profit as candles reveal", () => {
    let session = startReplay("AAPL", "2026-10-23", candles);
    session = replayTrade(session, {
      symbol: "AAPL",
      side: "buy",
      quantity: 10,
    });
    session = stepReplay(session).session;
    expect(replaySummary(session).pnl).toBeCloseTo(15);
  });

  it("fills a stop at its own price when a candle falls through it", () => {
    let session = startReplay("AAPL", "2026-10-23", candles);
    session = replayTrade(session, {
      symbol: "AAPL",
      side: "buy",
      quantity: 10,
      stopLoss: 98,
    });
    session = stepReplay(session).session;
    const { session: after, events } = stepReplay(session);
    expect(after.account.positions.AAPL).toBeUndefined();
    expect(after.account.trades[0]).toMatchObject({
      price: 98,
      trigger: "stop",
    });
    expect(events[0].message).toContain("Stop loss hit");
    expect(replaySummary(after)).toMatchObject({
      closed: 1,
      wins: 0,
      pnl: -20,
    });
  });

  it("checks the stop before the target inside one candle", () => {
    const wide = candle(0, 100, 110, 90, 100);
    expect(pricePath(wide, [95, 105], true)).toEqual([
      100, 95, 90, 105, 110, 100,
    ]);
    expect(pricePath(wide, [95, 105], false)).toEqual([
      100, 105, 110, 95, 90, 100,
    ]);
  });
});
