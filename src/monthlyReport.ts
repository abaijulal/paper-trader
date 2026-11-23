import { type DailyPlan, marketDay, scorePlan } from "./dailyPlan";
import { mistakeReport, type MistakeRow } from "./mistakes";
import type { Trade } from "./portfolio";
import {
  type ClosedTrade,
  closedTrades,
  type TradeGroup,
  tradeStats,
} from "./tradeStats";

/** One month of trading, for the printable report. Months are "YYYY-MM". */
export interface MonthlyReport {
  month: string;
  /** Orders placed in the month, opening or closing. */
  tradesPlaced: number;
  /** Trades closed in the month (a round trip counts once, when it closes). */
  closed: number;
  wins: number;
  winRate: number | null;
  totalPnl: number;
  averageWin: number | null;
  averageLoss: number | null;
  profitFactor: number | null;
  best: ClosedTrade | null;
  worst: ClosedTrade | null;
  /** Setups by P&L, best first. */
  setups: TradeGroup[];
  /** The costliest mistakes, up to three. */
  mistakes: MistakeRow[];
  /** Planned days: every rule kept, a rule broken, or no trades to judge. */
  plans: { kept: number; broken: number; idle: number };
}

/** The "YYYY-MM" a time falls in, New York time. */
export const monthOf = (time: number) => marketDay(time).slice(0, 7);

/** Every month with a trade or a plan, newest first, always including `current`. */
export function reportMonths(
  trades: Trade[],
  plans: DailyPlan[],
  current: string,
): string[] {
  return [
    ...new Set([
      current,
      ...trades.map((trade) => monthOf(trade.time)),
      ...plans.map((plan) => plan.date.slice(0, 7)),
    ]),
  ].sort((a, b) => b.localeCompare(a));
}

export function monthlyReport(
  trades: Trade[],
  plans: DailyPlan[],
  month: string,
): MonthlyReport {
  const closed = closedTrades(trades).filter(
    (trade) => monthOf(trade.closedAt) === month,
  );
  const stats = tradeStats(closed);
  const plansInMonth = plans.filter((plan) => plan.date.startsWith(month));
  const planCounts = { kept: 0, broken: 0, idle: 0 };
  for (const plan of plansInMonth) {
    const score = scorePlan(plan, trades);
    if (score.broken > 0) planCounts.broken++;
    else if (score.opened > 0 && score.rules.length > 0) planCounts.kept++;
    else planCounts.idle++;
  }
  return {
    month,
    tradesPlaced: trades.filter((trade) => monthOf(trade.time) === month)
      .length,
    closed: stats.closed,
    wins: stats.wins,
    winRate: stats.winRate,
    totalPnl: stats.totalPnl,
    averageWin: stats.averageWin,
    averageLoss: stats.averageLoss,
    profitFactor: stats.profitFactor,
    best: stats.best,
    worst: stats.closed > 1 ? stats.worst : null,
    setups: stats.bySetup.filter((group) => group.name !== "No setup tagged"),
    mistakes: mistakeReport(closed).rows.slice(0, 3),
    plans: planCounts,
  };
}

/** "November 2026" for "2026-11". */
export function monthName(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
