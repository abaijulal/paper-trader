import { type DailyPlan, marketDay, scorePlan } from "./dailyPlan";
import { formatSignedMoney } from "./format";
import { marketClock } from "./marketClock";
import { mistakeName } from "./mistakes";
import type { KeyValueStorage, Trade } from "./portfolio";
import { type ClosedTrade, closedTrades } from "./tradeStats";

/** One trading day looked back on: the daily partner of the weekly review. */
export interface DailyRecap {
  /** The New York market day, YYYY-MM-DD. */
  date: string;
  /** True once the regular session is over; before that it's "today so far". */
  final: boolean;
  /** Orders placed that day, opening or closing. */
  trades: number;
  closed: number;
  wins: number;
  /** Realized P&L of trades closed that day. */
  pnl: number;
  /** Today's P&L minus the average of earlier days with closed trades; null with none. */
  vsAverage: number | null;
  /** "✓ Every rule kept", "✗ 2 rules broken", or null without a plan for the day. */
  plan: { kept: boolean; text: string } | null;
  best: ClosedTrade | null;
  worst: ClosedTrade | null;
  /** Mistakes ticked on the day's closed trades, most ticked first. */
  mistakes: { name: string; count: number }[];
  /** The one thing to work on tomorrow, from what happened. */
  focus: string;
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const isStock = (trade: ClosedTrade) =>
  trade.kind === "stock" || trade.kind === "short";

/** The average realized P&L of earlier days that had closed trades. */
function averageDay(closed: ClosedTrade[], date: string): number | null {
  const byDay = new Map<string, number>();
  for (const trade of closed) {
    const day = marketDay(trade.closedAt);
    if (day < date) byDay.set(day, (byDay.get(day) ?? 0) + trade.pnl);
  }
  if (byDay.size === 0) return null;
  return [...byDay.values()].reduce((sum, pnl) => sum + pnl, 0) / byDay.size;
}

/** How many of the newest closed trades lost in a row. */
function lossStreak(closed: ClosedTrade[]): number {
  let streak = 0;
  for (const trade of [...closed].sort((a, b) => b.closedAt - a.closedAt)) {
    if (trade.pnl >= 0) break;
    streak++;
  }
  return streak;
}

/**
 * The day's recap, or null when nothing was traded or closed that day.
 * `trades` is the whole history; `plan` is the day's plan, if one was written.
 */
export function dailyRecap(
  trades: Trade[],
  plan: DailyPlan | null,
  nowMs: number,
): DailyRecap | null {
  const date = marketDay(nowMs);
  const placed = trades.filter((trade) => marketDay(trade.time) === date);
  const allClosed = closedTrades(trades);
  const closed = allClosed.filter(
    (trade) => marketDay(trade.closedAt) === date,
  );
  if (placed.length === 0 && closed.length === 0) return null;

  const session = marketClock(nowMs).session;
  const pnl = closed.reduce((sum, trade) => sum + trade.pnl, 0);
  const wins = closed.filter((trade) => trade.pnl > 0);
  const sorted = [...closed].sort((a, b) => b.pnl - a.pnl);
  const best = sorted[0]?.pnl > 0 ? sorted[0] : null;
  const last = sorted[sorted.length - 1];
  const worst = last?.pnl < 0 ? last : null;
  const average = averageDay(allClosed, date);

  const counts = new Map<string, number>();
  for (const trade of closed) {
    for (const id of trade.mistakes ?? []) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const mistakes = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({ name: mistakeName(id), count }));

  const score =
    plan && plan.date === date ? scorePlan(plan, trades) : undefined;
  const brokenRule = score?.rules.find((rule) => rule.status === "broken");
  const planLine = score
    ? score.broken > 0
      ? { kept: false, text: `✗ ${plural(score.broken, "rule")} broken` }
      : score.rules.length > 0
        ? { kept: true, text: "✓ Every rule kept" }
        : null
    : null;

  // The one thing to work on: the first of these that happened.
  const stocks = closed.filter(isStock);
  const noStop = stocks.filter((trade) => !trade.hadStop);
  const averageWin =
    wins.length > 0
      ? wins.reduce((sum, trade) => sum + trade.pnl, 0) / wins.length
      : null;
  const streak = lossStreak(closed);
  let focus: string;
  if (brokenRule) {
    focus = `Keep your plan's rule "${brokenRule.name}". ${brokenRule.detail}`;
  } else if (noStop.length > 0) {
    focus = `${noStop.length} of ${plural(stocks.length, "stock trade")} closed without a stop. Set one when you buy, so a bad trade has a limit.`;
  } else if (streak >= 3) {
    focus = `You lost the last ${streak} trades in a row. After two losses, step away for a few minutes before the next trade.`;
  } else if (worst && averageWin !== null && -worst.pnl > averageWin) {
    focus = `Your worst loss (${formatSignedMoney(worst.pnl)}) was bigger than your average win (${formatSignedMoney(averageWin)}). Cut losers sooner, or let winners run longer.`;
  } else if (mistakes.length > 0) {
    focus = `You ticked "${mistakes[0].name}"${mistakes[0].count > 1 ? ` ${mistakes[0].count} times` : ""}. Look for it before your first trade tomorrow.`;
  } else if (closed.length === 0) {
    focus =
      "Nothing closed yet. Decide where you'll take profit and where you'll cut the loss before the close.";
  } else if (pnl < 0) {
    focus =
      "A red day without a clear mistake. Reread your worst trade on the Log and ask whether the setup was really there.";
  } else {
    focus = `A good day: ${plural(wins.length, "win")}${planLine?.kept ? " and every rule kept" : ""}. Trade the same way tomorrow.`;
  }

  return {
    date,
    final: session !== "pre" && session !== "open",
    trades: placed.length,
    closed: closed.length,
    wins: wins.length,
    pnl,
    vsAverage: average === null || closed.length === 0 ? null : pnl - average,
    plan: planLine,
    best,
    worst,
    mistakes,
    focus,
  };
}

const HIDDEN_KEY = "paper-daily-recap-v1";

/** Whether the recap for `date` was hidden with "Hide". */
export function recapHidden(storage: KeyValueStorage, date: string): boolean {
  try {
    return storage.getItem(HIDDEN_KEY) === date;
  } catch {
    return false;
  }
}

export function hideRecap(storage: KeyValueStorage, date: string): void {
  try {
    storage.setItem(HIDDEN_KEY, date);
  } catch {
    // Without storage, the card comes back when the page opens again.
  }
}
