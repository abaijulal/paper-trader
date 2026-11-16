import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { replayTrade, startReplay, stepReplay } from "./replay";
import {
  addReplayRecord,
  loadReplayHistory,
  MAX_RECORDS,
  practiceStats,
  rememberReplay,
  type ReplayRecord,
  replayRecord,
} from "./replayHistory";

const DAY = Date.UTC(2026, 10, 12, 9, 30) / 1000;
/** A day of three 5-minute candles closing at the given prices. */
const candles = (closes: number[]): Candle[] =>
  closes.map((close, index) => ({
    time: DAY + index * 300,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1000,
  }));

/** Buys 10 at the open, steps to the end, and sells there if asked. */
function playedSession(closes: number[], sellAtEnd: boolean) {
  let session = startReplay("AAPL", "2026-11-12", candles(closes));
  session = replayTrade(session, { symbol: "AAPL", side: "buy", quantity: 10 });
  for (let step = 1; step < closes.length; step++) {
    session = stepReplay(session).session;
  }
  return sellAtEnd
    ? replayTrade(session, { symbol: "AAPL", side: "sell", quantity: 10 })
    : session;
}

const details = (id: string, now = 1000) => ({
  id,
  timeframe: "5m",
  finished: true,
  now,
});

const record = (id: string, pnl: number, playedAt: number): ReplayRecord => ({
  id,
  symbol: "AAPL",
  date: "2026-11-12",
  timeframe: "5m",
  playedAt,
  finished: true,
  pnl,
  closed: 0,
  wins: 0,
  trades: [],
});

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("replay history", () => {
  it("records a session's result and trades", () => {
    const saved = replayRecord(
      playedSession([100, 101, 103], true),
      details("a"),
    );
    expect(saved).toMatchObject({
      symbol: "AAPL",
      date: "2026-11-12",
      timeframe: "5m",
      pnl: 30,
      closed: 1,
      wins: 1,
      finished: true,
    });
    expect(saved?.trades).toHaveLength(2);
  });

  it("values a position still open at the last price shown", () => {
    const saved = replayRecord(
      playedSession([100, 101, 98], false),
      details("a"),
    );
    expect(saved).toMatchObject({ pnl: -20, closed: 0 });
  });

  it("keeps nothing for a session with no trades", () => {
    const session = startReplay("AAPL", "2026-11-12", candles([100, 101]));
    expect(replayRecord(session, details("a"))).toBeNull();
  });

  it("replaces a session saved twice and lists the newest first", () => {
    let records = addReplayRecord([], record("a", 10, 1));
    records = addReplayRecord(records, record("b", 20, 2));
    records = addReplayRecord(records, record("a", 15, 3));
    expect(records.map((item) => [item.id, item.pnl])).toEqual([
      ["a", 15],
      ["b", 20],
    ]);
  });

  it("drops the oldest sessions past the limit", () => {
    let records: ReplayRecord[] = [];
    for (let index = 0; index < MAX_RECORDS + 5; index++) {
      records = addReplayRecord(records, record(`s${index}`, 1, index));
    }
    expect(records).toHaveLength(MAX_RECORDS);
    expect(records[0].id).toBe(`s${MAX_RECORDS + 4}`);
  });

  it("adds up practice results across sessions", () => {
    const win = replayRecord(
      playedSession([100, 101, 103], true),
      details("w"),
    )!;
    const loss = replayRecord(
      playedSession([100, 99, 98], true),
      details("l", 2000),
    )!;
    const stats = practiceStats([loss, win]);
    expect(stats).toMatchObject({
      sessions: 2,
      profitable: 1,
      totalPnl: 10,
      closed: 2,
      wins: 1,
      winRate: 0.5,
      averageWin: 30,
      averageLoss: -20,
    });
    expect(stats.best?.id).toBe("w");
    expect(stats.worst?.id).toBe("l");
  });

  it("has empty stats with no sessions", () => {
    expect(practiceStats([])).toMatchObject({
      sessions: 0,
      winRate: null,
      best: null,
    });
  });

  it("saves to storage and reads back, ignoring a damaged save", () => {
    const storage = memoryStorage();
    expect(rememberReplay(storage, null)).toBe(false);
    expect(rememberReplay(storage, record("a", 5, 1))).toBe(true);
    expect(loadReplayHistory(storage).map((item) => item.id)).toEqual(["a"]);
    storage.setItem("paper-replay-history-v1", "{not json");
    expect(loadReplayHistory(storage)).toEqual([]);
  });
});
