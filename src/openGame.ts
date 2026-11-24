import type { Candle } from "./marketApi";
import type { KeyValueStorage } from "./portfolio";
import {
  candleDate,
  currentCandle,
  replaySummary,
  replayTrade,
  type ReplaySession,
  startReplay,
} from "./replay";

/** The first half hour: one-minute candles from 9:30 to 9:59. */
export const OPEN_CANDLES = 30;
/** Busy stocks, so every open has real movement. */
export const OPEN_STOCKS = [
  "SPY",
  "QQQ",
  "AAPL",
  "NVDA",
  "TSLA",
  "AMD",
  "MSFT",
  "AMZN",
  "META",
];
/** Candles kept from before the open, for context: the last hour of the day before. */
export const CONTEXT_CANDLES = 60;
/** One-minute candles only go back about a month. */
const LOOKBACK_DAYS = 28;
const STORAGE_KEY = "paper-open-game-v1";
const KEPT_RESULTS = 50;

/** Weekdays before `today` (YYYY-MM-DD) within the last four weeks, newest first. */
export function recentWeekdays(today: string): string[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  const days: string[] = [];
  for (let back = 1; back <= LOOKBACK_DAYS; back++) {
    const day = new Date(start - back * 86_400_000);
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      days.push(day.toISOString().slice(0, 10));
    }
  }
  return days;
}

/** A random stock and day to play. */
export function pickOpen(
  today: string,
  random: () => number = Math.random,
): { symbol: string; date: string } {
  const days = recentWeekdays(today);
  return {
    symbol: OPEN_STOCKS[Math.floor(random() * OPEN_STOCKS.length)],
    date: days[Math.floor(random() * days.length)],
  };
}

/** A round in play: the session shows the open; `rest` is the rest of that day, shown at the end. */
export interface OpenRound {
  session: ReplaySession;
  /** The candle index of 9:59, where trading stops. */
  lastIndex: number;
  rest: Candle[];
}

/**
 * Starts a round on the first candle of `date`, with the last hour before
 * it kept for context, so the open fills most of the chart. Throws when the market was closed that day or the day has
 * less than half an hour of candles.
 */
export function startOpenRound(
  symbol: string,
  date: string,
  candles: Candle[],
): OpenRound {
  const full = startReplay(symbol, date, candles);
  const day = full.candles.filter((candle) => candleDate(candle) === date);
  if (day.length < OPEN_CANDLES) {
    throw new Error(`${symbol} has too few candles on ${date}.`);
  }
  const first = Math.max(0, full.startIndex - CONTEXT_CANDLES);
  const startIndex = full.startIndex - first;
  const lastIndex = startIndex + OPEN_CANDLES - 1;
  const kept = full.candles.slice(first);
  return {
    session: {
      ...full,
      candles: kept.slice(0, lastIndex + 1),
      startIndex,
      cursor: startIndex,
    },
    lastIndex,
    rest: kept.slice(lastIndex + 1),
  };
}

/** Closes whatever is open (a long or a short) at the current candle's close. */
export function closeAll(session: ReplaySession): ReplaySession {
  const held = session.account.positions[session.symbol]?.quantity ?? 0;
  if (held === 0) return session;
  return replayTrade(session, {
    symbol: session.symbol,
    side: held > 0 ? "sell" : "buy",
    quantity: Math.abs(held),
  });
}

/** One finished round. */
export interface OpenResult {
  symbol: string;
  date: string;
  pnl: number;
  /** Buys and sells made, including the automatic close at 10:00. */
  trades: number;
  /** Milliseconds since 1970, when it was played. */
  playedAt: number;
}

/** Ends a round: closes anything open and scores it. */
export function finishOpenRound(
  round: OpenRound,
  playedAt: number,
): { session: ReplaySession; result: OpenResult } {
  const session = closeAll(round.session);
  return {
    session,
    result: {
      symbol: session.symbol,
      date: session.date,
      pnl: Math.round(replaySummary(session).pnl * 100) / 100,
      trades: session.account.trades.length,
      playedAt,
    },
  };
}

/** The position and P&L so far, priced at the current candle. */
export function openStatus(session: ReplaySession): {
  shares: number;
  pnl: number;
  price: number;
} {
  return {
    shares: session.account.positions[session.symbol]?.quantity ?? 0,
    pnl: replaySummary(session).pnl,
    price: currentCandle(session).close,
  };
}

export function loadOpenResults(storage: KeyValueStorage): OpenResult[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (item): item is OpenResult =>
            typeof item?.symbol === "string" &&
            typeof item?.date === "string" &&
            Number.isFinite(item?.pnl),
        )
      : [];
  } catch {
    return [];
  }
}

/** Adds a result (newest first), keeping the last 50. */
export function saveOpenResult(
  storage: KeyValueStorage,
  results: OpenResult[],
  result: OpenResult,
): OpenResult[] {
  const next = [result, ...results].slice(0, KEPT_RESULTS);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Kept until the page closes.
  }
  return next;
}

/** Rounds played, average P&L, and the best five, highest first. */
export function openStats(results: OpenResult[]): {
  played: number;
  average: number | null;
  best: OpenResult[];
} {
  return {
    played: results.length,
    average: results.length
      ? results.reduce((sum, result) => sum + result.pnl, 0) / results.length
      : null,
    best: [...results].sort((a, b) => b.pnl - a.pnl).slice(0, 5),
  };
}
