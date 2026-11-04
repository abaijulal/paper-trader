import { runBacktest, type Strategy } from "./backtest";
import type { Candle } from "./marketApi";

/** A simple rule-following trader to compete against. */
export interface Bot {
  id: string;
  name: string;
  /** Its rules, in plain words. */
  rules: string;
  strategy: Strategy;
}

/** Each bot trade uses this much of its $100,000. */
export const BOT_TRADE_SIZE = 10_000;

/** Rules run on 5-minute candles. maxHold is in candles: 24 is two hours. */
export const BOTS: Bot[] = [
  {
    id: "dip",
    name: "Dip buyer",
    rules:
      "Buys when RSI drops below 30 on 5-minute candles. Sells at +1%, stops out at −0.5%, or gives up after 2 hours.",
    strategy: {
      side: "long",
      entry: { kind: "rsiBelow", level: 30 },
      targetPercent: 1,
      stopPercent: 0.5,
      maxHold: 24,
    },
  },
  {
    id: "breakout",
    name: "Breakout chaser",
    rules:
      "Buys when price closes above its high of the last hour. Sells at +1%, stops out at −0.5%, or gives up after 2 hours.",
    strategy: {
      side: "long",
      entry: { kind: "breakout", days: 12 },
      targetPercent: 1,
      stopPercent: 0.5,
      maxHold: 24,
    },
  },
  {
    id: "trend",
    name: "Trend follower",
    rules:
      "Buys when EMA 9 crosses above EMA 21. Sells at +1.5%, stops out at −0.75%, or gives up after 3 hours.",
    strategy: {
      side: "long",
      entry: { kind: "emaCrossUp" },
      targetPercent: 1.5,
      stopPercent: 0.75,
      maxHold: 36,
    },
  },
];

export interface BotTrade {
  symbol: string;
  /** Candle times: New York clock written as UTC, like the charts. */
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  reason: "stop" | "target" | "time" | "end";
}

/** YYYY-MM-DD of a candle time (already on the New York clock). */
export const sessionDate = (time: number) =>
  new Date(time * 1000).toISOString().slice(0, 10);

/** The trading days in a set of candles, oldest first. */
export function sessions(candles: Candle[]): string[] {
  return [...new Set(candles.map((candle) => sessionDate(candle.time)))];
}

/**
 * The bot's trades on one stock for one trading day. The day before is
 * included so indicators have history, but only trades that start on `day`
 * count, and every trade is closed by the end of that day.
 */
export function botTradesForDay(
  symbol: string,
  candles: Candle[],
  bot: Bot,
  day: string,
): BotTrade[] {
  const days = sessions(candles);
  const index = days.indexOf(day);
  if (index < 0) return [];
  const window = new Set(days.slice(Math.max(0, index - 1), index + 1));
  const slice = candles.filter((candle) =>
    window.has(sessionDate(candle.time)),
  );
  return runBacktest(slice, bot.strategy)
    .filter((trade) => sessionDate(trade.entryTime) === day)
    .map((trade) => ({
      symbol,
      entryTime: trade.entryTime,
      exitTime: trade.exitTime,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      pnl: trade.returnFraction * BOT_TRADE_SIZE,
      reason: trade.reason,
    }));
}

/** One day's match: your account's change against the bot's P&L. */
export interface MatchDay {
  date: string;
  botId: string;
  you: number;
  bot: number;
}

export type Outcome = "win" | "loss" | "tie";

export function outcomeOf(day: MatchDay): Outcome {
  const gap = day.you - day.bot;
  return Math.abs(gap) < 0.01 ? "tie" : gap > 0 ? "win" : "loss";
}

/** Saves today's score, replacing an earlier one for the same day and bot. */
export function recordDay(history: MatchDay[], day: MatchDay): MatchDay[] {
  return [
    ...history.filter(
      (item) => !(item.date === day.date && item.botId === day.botId),
    ),
    day,
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Wins, losses, and ties against one bot over the week starting `weekStart`. */
export function weekTally(
  history: MatchDay[],
  botId: string,
  weekStart: string,
): Record<Outcome, number> {
  const weekEnd = new Date(
    Date.parse(`${weekStart}T00:00:00Z`) + 7 * 86_400_000,
  )
    .toISOString()
    .slice(0, 10);
  const tally = { win: 0, loss: 0, tie: 0 };
  for (const day of history) {
    if (day.botId === botId && day.date >= weekStart && day.date < weekEnd) {
      tally[outcomeOf(day)]++;
    }
  }
  return tally;
}

const MATCH_KEY = "paper-bot-matches-v1";

export function loadMatches(storage: Pick<Storage, "getItem">): MatchDay[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(MATCH_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (day): day is MatchDay =>
            typeof day?.date === "string" &&
            typeof day?.you === "number" &&
            typeof day?.bot === "number",
        )
      : [];
  } catch {
    return [];
  }
}

export function saveMatches(
  storage: Pick<Storage, "setItem">,
  history: MatchDay[],
): void {
  try {
    storage.setItem(MATCH_KEY, JSON.stringify(history));
  } catch {
    // Without storage the scoreboard lasts until the page closes.
  }
}
