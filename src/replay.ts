import type { Candle } from "./marketApi";
import { type OrderEvent, processOrders } from "./orders";
import {
  type Account,
  equity,
  newAccount,
  type Order,
  placeMarketOrder,
  STARTING_CASH,
} from "./portfolio";
import { closedTrades, tradeStats } from "./tradeStats";

/** A practice session trading one past day, candle by candle, with its own $100,000. */
export interface ReplaySession {
  symbol: string;
  /** The day being replayed, YYYY-MM-DD. */
  date: string;
  /** Earlier days for context, then the replayed day (times in exchange-local seconds). */
  candles: Candle[];
  /** Index of the replayed day's first candle. */
  startIndex: number;
  /** Index of the newest candle shown; later ones are still hidden. */
  cursor: number;
  account: Account;
}

/** The YYYY-MM-DD of a candle (its time is already in exchange-local seconds). */
export const candleDate = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/** Starts a session showing the replayed day's opening candle. Throws if that day had no trading. */
export function startReplay(
  symbol: string,
  date: string,
  candles: Candle[],
): ReplaySession {
  const upToDay = candles.filter((candle) => candleDate(candle) <= date);
  const startIndex = upToDay.findIndex((candle) => candleDate(candle) === date);
  if (startIndex < 0) {
    throw new Error(
      `The market wasn't open on ${date} (a weekend or holiday?). Pick another day.`,
    );
  }
  return {
    symbol,
    date,
    candles: upToDay,
    startIndex,
    cursor: startIndex,
    account: newAccount(),
  };
}

export const currentCandle = (session: ReplaySession) =>
  session.candles[session.cursor];

export const isFinished = (session: ReplaySession) =>
  session.cursor >= session.candles.length - 1;

/** Milliseconds for a candle's trades, so they read as exchange-local times in UTC. */
const tradeTime = (candle: Candle) => candle.time * 1000;

/**
 * The prices a candle passed through, in a likely order: the open, then the side that hurts
 * the position first (stops), then the other side (targets), then the close. Any stop, target,
 * or limit price inside the candle is visited exactly, so it fills at its own price; a gap past
 * it at the open fills at the open, as in real markets.
 */
export function pricePath(
  candle: Candle,
  levels: number[],
  long: boolean,
): number[] {
  const inside = levels.filter(
    (level) => level >= candle.low && level <= candle.high,
  );
  const down = inside
    .filter((level) => level <= candle.open)
    .sort((a, b) => b - a);
  const up = inside
    .filter((level) => level > candle.open)
    .sort((a, b) => a - b);
  return long
    ? [candle.open, ...down, candle.low, ...up, candle.high, candle.close]
    : [candle.open, ...up, candle.high, ...down, candle.low, candle.close];
}

/** Reveals the next candle and fills any stops, targets, or limit orders it reached. */
export function stepReplay(session: ReplaySession): {
  session: ReplaySession;
  events: OrderEvent[];
} {
  if (isFinished(session)) return { session, events: [] };
  const cursor = session.cursor + 1;
  const candle = session.candles[cursor];
  const position = session.account.positions[session.symbol];
  const levels = [
    position?.stopLoss,
    position?.takeProfit,
    ...session.account.orders.map((order) => order.limitPrice),
  ].filter((level): level is number => level !== undefined);
  let account = session.account;
  const events: OrderEvent[] = [];
  for (const price of pricePath(
    candle,
    levels,
    (position?.quantity ?? 1) > 0,
  )) {
    const result = processOrders(
      account,
      { [session.symbol]: price },
      tradeTime(candle),
    );
    account = result.account;
    events.push(...result.events);
  }
  return { session: { ...session, cursor, account }, events };
}

/** Places a market order at the current candle's close. */
export function replayTrade(
  session: ReplaySession,
  order: Order,
): ReplaySession {
  const candle = currentCandle(session);
  return {
    ...session,
    account: placeMarketOrder(
      session.account,
      order,
      candle.close,
      tradeTime(candle),
    ),
  };
}

export interface ReplaySummary {
  value: number;
  pnl: number;
  closed: number;
  wins: number;
}

/**
 * The session's result so far. `prices` adds marks for anything besides the
 * stock (replay options are priced in replayOptions.ts).
 */
export function replaySummary(
  session: ReplaySession,
  prices: Record<string, number> = {},
): ReplaySummary {
  const value = equity(session.account, {
    ...prices,
    [session.symbol]: currentCandle(session).close,
  });
  const stats = tradeStats(closedTrades(session.account.trades));
  return {
    value,
    pnl: value - STARTING_CASH,
    closed: stats.closed,
    wins: stats.wins,
  };
}
