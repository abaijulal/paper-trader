import { STARTING_CASH, type Trade } from "./portfolio";
import { revengeWarnings } from "./revengeGuard";
import { closedTrades } from "./tradeStats";

export type Letter = "A" | "B" | "C" | "D" | "F";

export interface Grade {
  habit: string;
  /** null when the week had nothing to grade on this habit. */
  letter: Letter | null;
  /** The numbers behind the grade, in plain words. */
  detail: string;
  /** What to do to raise it. */
  tip: string;
}

export interface ReportCard {
  /** Monday of the week, YYYY-MM-DD in New York. */
  weekStart: string;
  trades: number;
  closed: number;
  pnl: number;
  winRate: number | null;
  grades: Grade[];
  overall: Letter | null;
  /** The tip for the weakest graded habit. */
  focus: string | null;
}

const DAY_MS = 86_400_000;
const LETTERS: Letter[] = ["A", "B", "C", "D", "F"];
/** A trade risking more than this share of the account at its stop is "too big". */
export const MAX_RISK_SHARE = 0.02;

/** The New York date (YYYY-MM-DD) of a time in milliseconds. */
const newYorkDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** Monday of the week containing `ms`, in New York. */
export function weekStartOf(ms: number): string {
  const date = newYorkDate(ms);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 is Sunday
  return addDays(date, -((weekday + 6) % 7));
}

export const shiftWeek = (weekStart: string, weeks: number) =>
  addDays(weekStart, weeks * 7);

/** A letter from a 0–1 score: 90% is an A, 75% a B, 50% a C, 25% a D. */
function letterFor(score: number): Letter {
  if (score >= 0.9) return "A";
  if (score >= 0.75) return "B";
  if (score >= 0.5) return "C";
  if (score >= 0.25) return "D";
  return "F";
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;
/** A risk share like 0.012 as "1.2%", or "under 0.1%" for tiny ones. */
const riskText = (fraction: number) =>
  fraction < 0.001 ? "under 0.1%" : `${(fraction * 100).toFixed(1)}%`;

/** Grades one week of stock trades on four habits. `trades` is the whole history, newest first. */
export function reportCard(trades: Trade[], weekStart: string): ReportCard {
  const weekEnd = addDays(weekStart, 7);
  const inWeek = (ms: number) => {
    const date = newYorkDate(ms);
    return date >= weekStart && date < weekEnd;
  };
  const stocks = trades.filter((trade) => trade.contract === undefined);
  const week = stocks.filter((trade) => inWeek(trade.time));
  const opens = week.filter((trade) => trade.realizedPnl === undefined);
  const closed = closedTrades(stocks).filter((trade) => inWeek(trade.closedAt));
  const grades: Grade[] = [];

  // 1. Stop losses on new trades.
  const withStop = opens.filter((trade) => trade.stopLoss !== undefined);
  grades.push({
    habit: "Stop losses",
    letter: opens.length ? letterFor(withStop.length / opens.length) : null,
    detail: opens.length
      ? `${withStop.length} of ${opens.length} new trades had a stop (${percent(withStop.length / opens.length)}).`
      : "No new trades to grade.",
    tip: "Set a stop loss on every trade before you press Buy, so you decide your worst case while you're calm.",
  });

  // 2. Trade size: what each stopped trade would lose at its stop.
  const risks = withStop.map(
    (trade) =>
      (Math.abs(trade.price - (trade.stopLoss ?? trade.price)) *
        trade.quantity) /
      STARTING_CASH,
  );
  const sized = risks.filter((risk) => risk <= MAX_RISK_SHARE);
  grades.push({
    habit: "Trade size",
    letter: risks.length ? letterFor(sized.length / risks.length) : null,
    detail: risks.length
      ? `${sized.length} of ${risks.length} trades with a stop risked 2% of the account or less (biggest: ${riskText(Math.max(...risks))}).`
      : "Needs trades with a stop to grade.",
    tip: "Use Risk per trade on the ticket: at 1%, a stopped-out trade costs about $1,000, never more.",
  });

  // 3. Revenge trades: the same rules as the Take a breath card.
  const revenge = opens.filter(
    (trade) =>
      revengeWarnings(
        stocks.filter((earlier) => earlier.time < trade.time),
        trade.quantity * trade.price,
        trade.time,
      ).length > 0,
  );
  grades.push({
    habit: "Revenge trades",
    letter: opens.length ? (LETTERS[Math.min(revenge.length, 4)] ?? "F") : null,
    detail: opens.length
      ? revenge.length === 0
        ? "No trades right after a loss or a losing streak."
        : `${revenge.length} trade${revenge.length === 1 ? "" : "s"} placed right after a loss, a losing streak, or oversized after a loss.`
      : "No new trades to grade.",
    tip: "After a loss, step away for a few minutes. When the Take a breath card shows up, try Cancel.",
  });

  // 4. Winners bigger than losers.
  const wins = closed.filter((trade) => trade.pnl > 0);
  const losses = closed.filter((trade) => trade.pnl < 0);
  const average = (list: typeof closed) =>
    list.reduce((sum, trade) => sum + trade.pnl, 0) / list.length;
  const ratio =
    wins.length && losses.length
      ? average(wins) / Math.abs(average(losses))
      : null;
  grades.push({
    habit: "Winners vs losers",
    letter:
      ratio === null
        ? null
        : ratio >= 2
          ? "A"
          : ratio >= 1.5
            ? "B"
            : ratio >= 1
              ? "C"
              : ratio >= 0.5
                ? "D"
                : "F",
    detail:
      ratio === null
        ? "Needs at least one winning and one losing trade."
        : `Average win was ${ratio.toFixed(1)}× the average loss.`,
    tip: "Set a take-profit at least twice as far as your stop, and let winners reach it instead of selling early.",
  });

  const graded = grades.filter((grade) => grade.letter !== null);
  const points = graded.map((grade) => LETTERS.indexOf(grade.letter!));
  const overall = graded.length
    ? LETTERS[Math.round(points.reduce((a, b) => a + b, 0) / points.length)]
    : null;
  const weakest = graded.reduce<Grade | null>(
    (worst, grade) =>
      !worst || LETTERS.indexOf(grade.letter!) > LETTERS.indexOf(worst.letter!)
        ? grade
        : worst,
    null,
  );
  return {
    weekStart,
    trades: week.length,
    closed: closed.length,
    pnl: closed.reduce((sum, trade) => sum + trade.pnl, 0),
    winRate: closed.length ? wins.length / closed.length : null,
    grades,
    overall,
    focus: weakest && weakest.letter !== "A" ? weakest.tip : null,
  };
}
