import type { KeyValueStorage, Trade } from "./portfolio";
import type { ReplaySession } from "./replay";
import { replaySummary } from "./replay";
import { replayPrices } from "./replayOptions";
import { closedTrades, tradeStats } from "./tradeStats";

const STORAGE_KEY = "paper-replay-history-v1";
/** Older sessions drop off, so the browser's storage doesn't fill up. */
export const MAX_RECORDS = 60;

/** One finished (or abandoned) bar-replay session, kept for Analysis. */
export interface ReplayRecord {
  /** When the session started, as a string; saving it again replaces the earlier copy. */
  id: string;
  symbol: string;
  /** The day replayed, YYYY-MM-DD. */
  date: string;
  /** The candle size used, e.g. "5m". */
  timeframe: string;
  /** Milliseconds since 1970, when it was saved. */
  playedAt: number;
  /** Whether the day was played to its last candle. */
  finished: boolean;
  /** Profit or loss on the $100,000 practice balance, open positions at the last price shown. */
  pnl: number;
  closed: number;
  wins: number;
  /** The session's trades, newest first (times are exchange-local). */
  trades: Trade[];
}

/** The record for a session, or null when no trade was made (nothing worth keeping). */
export function replayRecord(
  session: ReplaySession,
  details: { id: string; timeframe: string; finished: boolean; now: number },
): ReplayRecord | null {
  if (session.account.trades.length === 0) return null;
  const summary = replaySummary(session, replayPrices(session));
  return {
    id: details.id,
    symbol: session.symbol,
    date: session.date,
    timeframe: details.timeframe,
    playedAt: details.now,
    finished: details.finished,
    pnl: Math.round(summary.pnl * 100) / 100,
    closed: summary.closed,
    wins: summary.wins,
    trades: session.account.trades,
  };
}

/** Adds a record (replacing one with the same id), newest first, keeping the latest `MAX_RECORDS`. */
export function addReplayRecord(
  records: ReplayRecord[],
  record: ReplayRecord,
): ReplayRecord[] {
  return [record, ...records.filter((item) => item.id !== record.id)]
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, MAX_RECORDS);
}

export interface PracticeStats {
  sessions: number;
  /** Sessions that ended with more than they started with. */
  profitable: number;
  totalPnl: number;
  closed: number;
  wins: number;
  /** Share of closed replay trades that made money; null with none closed. */
  winRate: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  best: ReplayRecord | null;
  worst: ReplayRecord | null;
}

/** Totals across every saved replay session, with trade stats from their closed trades. */
export function practiceStats(records: ReplayRecord[]): PracticeStats {
  const stats = tradeStats(
    records.flatMap((record) => closedTrades(record.trades)),
  );
  const byPnl = [...records].sort((a, b) => b.pnl - a.pnl);
  return {
    sessions: records.length,
    profitable: records.filter((record) => record.pnl > 0).length,
    totalPnl: records.reduce((sum, record) => sum + record.pnl, 0),
    closed: stats.closed,
    wins: stats.wins,
    winRate: stats.winRate,
    averageWin: stats.averageWin,
    averageLoss: stats.averageLoss,
    best: byPnl[0] ?? null,
    worst: byPnl.length ? byPnl[byPnl.length - 1] : null,
  };
}

export function loadReplayHistory(storage: KeyValueStorage): ReplayRecord[] {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.pnl === "number" &&
            Array.isArray(item.trades),
        )
      : [];
  } catch {
    // A damaged save reads as no history rather than breaking the page.
    return [];
  }
}

export function saveReplayHistory(
  storage: KeyValueStorage,
  records: ReplayRecord[],
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(records));
}

/** Saves a session's record into the browser's history; returns whether there was one to save. */
export function rememberReplay(
  storage: KeyValueStorage,
  record: ReplayRecord | null,
): boolean {
  if (!record) return false;
  saveReplayHistory(
    storage,
    addReplayRecord(loadReplayHistory(storage), record),
  );
  return true;
}
