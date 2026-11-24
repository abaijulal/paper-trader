import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import {
  closeAll,
  finishOpenRound,
  loadOpenResults,
  OPEN_CANDLES,
  OPEN_STOCKS,
  openStats,
  type OpenResult,
  openStatus,
  pickOpen,
  recentWeekdays,
  saveOpenResult,
  startOpenRound,
} from "./openGame";
import { replayTrade, stepReplay } from "./replay";

/** Minute candles for a day (exchange-local seconds), starting at 9:30, rising $0.10 a minute. */
function day(date: string, minutes: number, startPrice = 100): Candle[] {
  const open = Date.parse(`${date}T09:30:00Z`) / 1000;
  return Array.from({ length: minutes }, (_, i) => {
    const price = startPrice + i * 0.1;
    return {
      time: open + i * 60,
      open: price,
      high: price + 0.05,
      low: price - 0.05,
      close: price,
      volume: 1000,
    };
  });
}

const candles = [...day("2026-11-20", 60, 90), ...day("2026-11-23", 390)];

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("picking a day", () => {
  it("lists weekdays in the last four weeks, not today or weekends", () => {
    const days = recentWeekdays("2026-11-24");
    expect(days[0]).toBe("2026-11-23");
    expect(days).not.toContain("2026-11-24");
    expect(days).not.toContain("2026-11-22"); // Sunday
    expect(days).not.toContain("2026-11-21"); // Saturday
    expect(days).toHaveLength(20);
    expect(days[days.length - 1]).toBe("2026-10-27");
  });

  it("picks one of the stocks and one of those days", () => {
    const pick = pickOpen("2026-11-24", () => 0.999);
    expect(OPEN_STOCKS).toContain(pick.symbol);
    expect(recentWeekdays("2026-11-24")).toContain(pick.date);
  });
});

describe("a round", () => {
  it("shows the day's first candle, with earlier days for context", () => {
    const round = startOpenRound("SPY", "2026-11-23", candles);
    expect(round.session.startIndex).toBe(60);
    expect(round.session.cursor).toBe(60);
    expect(round.lastIndex).toBe(60 + OPEN_CANDLES - 1);
    // The candles after 9:59 are held back until the end.
    expect(round.session.candles).toHaveLength(60 + OPEN_CANDLES);
    expect(round.rest).toHaveLength(390 - OPEN_CANDLES);
  });

  it("keeps only the last hour before the open for context", () => {
    const long = [
      ...day("2026-11-19", 390, 80),
      ...day("2026-11-20", 390, 90),
      ...day("2026-11-23", 390),
    ];
    const round = startOpenRound("SPY", "2026-11-23", long);
    expect(round.session.startIndex).toBe(60);
    expect(round.session.candles[0]).toEqual(long[780 - 60]);
    expect(round.session.candles[60]).toEqual(long[780]);
    expect(round.lastIndex).toBe(89);
    expect(round.rest[0]).toEqual(long[780 + OPEN_CANDLES]);
  });

  it("refuses a day the market was closed or a short day", () => {
    expect(() => startOpenRound("SPY", "2026-11-22", candles)).toThrow();
    expect(() =>
      startOpenRound("SPY", "2026-11-23", [
        ...day("2026-11-20", 60),
        ...day("2026-11-23", 10),
      ]),
    ).toThrow(/too few/);
  });

  it("closes a long at the last candle and scores the profit", () => {
    const round = startOpenRound("SPY", "2026-11-23", candles);
    // Buy 100 at the first close ($100), hold to 9:59 ($102.90).
    let session = replayTrade(round.session, {
      symbol: "SPY",
      side: "buy",
      quantity: 100,
    });
    while (session.cursor < round.lastIndex) {
      session = stepReplay(session).session;
    }
    expect(openStatus(session).shares).toBe(100);
    const { session: done, result } = finishOpenRound(
      { ...round, session },
      123,
    );
    expect(done.account.positions.SPY).toBeUndefined();
    expect(result).toEqual({
      symbol: "SPY",
      date: "2026-11-23",
      pnl: 290,
      trades: 2,
      playedAt: 123,
    });
  });

  it("closes a short too, losing as the price rises", () => {
    const round = startOpenRound("SPY", "2026-11-23", candles);
    let session = replayTrade(round.session, {
      symbol: "SPY",
      side: "sell",
      quantity: 10,
    });
    for (let i = 0; i < 10; i++) session = stepReplay(session).session;
    expect(openStatus(session).shares).toBe(-10);
    session = closeAll(session);
    expect(openStatus(session).shares).toBe(0);
    expect(openStatus(session).pnl).toBeCloseTo(-10, 6);
  });

  it("scores zero when you sit it out", () => {
    const round = startOpenRound("SPY", "2026-11-23", candles);
    expect(finishOpenRound(round, 1).result.pnl).toBe(0);
    expect(finishOpenRound(round, 1).result.trades).toBe(0);
  });
});

describe("results", () => {
  const result = (pnl: number): OpenResult => ({
    symbol: "SPY",
    date: "2026-11-23",
    pnl,
    trades: 2,
    playedAt: pnl,
  });

  it("saves newest first and survives a reload", () => {
    const storage = memory();
    let list = saveOpenResult(storage, [], result(50));
    list = saveOpenResult(storage, list, result(-20));
    expect(list.map((r) => r.pnl)).toEqual([-20, 50]);
    expect(loadOpenResults(storage)).toEqual(list);
  });

  it("ignores a damaged save", () => {
    const storage = memory();
    storage.setItem("paper-open-game-v1", "{oops");
    expect(loadOpenResults(storage)).toEqual([]);
    storage.setItem("paper-open-game-v1", '[{"symbol":"SPY"}]');
    expect(loadOpenResults(storage)).toEqual([]);
  });

  it("averages rounds and lists the best five, highest first", () => {
    const stats = openStats([10, -40, 300, 5, 80, 120, -5].map(result));
    expect(stats.played).toBe(7);
    expect(stats.average).toBeCloseTo(470 / 7);
    expect(stats.best.map((r) => r.pnl)).toEqual([300, 120, 80, 10, 5]);
    expect(openStats([]).average).toBe(null);
  });
});
