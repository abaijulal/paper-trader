import type { Trade } from "./portfolio";
import { type Letter, reportCard, shiftWeek, weekStartOf } from "./reportCard";
import { type ClosedTrade, closedTrades } from "./tradeStats";

export interface WeeklyReview {
  /** Monday of the week reviewed, YYYY-MM-DD. */
  weekStart: string;
  trades: number;
  closed: number;
  pnl: number;
  winRate: number | null;
  overall: Letter | null;
  /** The biggest winner, if any trade made money. */
  best: ClosedTrade | null;
  /** The biggest loser, if any trade lost money. */
  worst: ClosedTrade | null;
  /** Habits graded below a B, with the numbers behind them. */
  slipped: string[];
  /** The one thing to work on this week. */
  focus: string;
}

const DAY_MS = 86_400_000;

/**
 * A look back at last week (Monday to Sunday, New York time), or null when
 * there were no trades that week. `trades` is the whole history, newest first.
 */
export function weeklyReview(
  trades: Trade[],
  nowMs: number,
): WeeklyReview | null {
  const weekStart = shiftWeek(weekStartOf(nowMs), -1);
  const card = reportCard(trades, weekStart);
  // Options count here too; the report card grades only stock habits.
  const inWeek = (ms: number) => weekStartOf(ms) === weekStart;
  const all = trades.filter((trade) => inWeek(trade.time));
  if (all.length === 0) return null;

  const closed = closedTrades(trades).filter((trade) => inWeek(trade.closedAt));
  const pnl = closed.reduce((sum, trade) => sum + trade.pnl, 0);
  const sorted = [...closed].sort((a, b) => b.pnl - a.pnl);
  const best = sorted[0]?.pnl > 0 ? sorted[0] : null;
  const last = sorted[sorted.length - 1];
  const worst = last?.pnl < 0 ? last : null;
  const wins = closed.filter((trade) => trade.pnl > 0).length;

  return {
    weekStart,
    trades: all.length,
    closed: closed.length,
    pnl,
    winRate: closed.length ? wins / closed.length : null,
    overall: card.overall,
    best,
    worst,
    slipped: card.grades
      .filter(
        (grade) =>
          grade.letter !== null && grade.letter !== "A" && grade.letter !== "B",
      )
      .map((grade) => `${grade.habit} (${grade.letter}): ${grade.detail}`),
    focus:
      card.focus ??
      (card.overall === null
        ? "Set a stop loss on your next trade so next week's review can grade your habits."
        : "Every habit graded well. Keep the same rules this week."),
  };
}

/** True if the card for `weekStart` was already closed with "Got it". */
export function wasDismissed(
  storage: Pick<Storage, "getItem">,
  weekStart: string,
): boolean {
  try {
    return storage.getItem(DISMISSED_KEY) === weekStart;
  } catch {
    return false;
  }
}

export function dismiss(storage: Pick<Storage, "setItem">, weekStart: string) {
  try {
    storage.setItem(DISMISSED_KEY, weekStart);
  } catch {
    // Without storage, the card comes back next time the page opens.
  }
}

const DISMISSED_KEY = "paper-weekly-review-v1";

/** "Nov 2 – Nov 8" for a week starting Monday Nov 2. */
export function weekLabel(weekStart: string): string {
  const format = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const start = Date.parse(`${weekStart}T12:00:00Z`);
  return `${format(start)} – ${format(start + 6 * DAY_MS)}`;
}
