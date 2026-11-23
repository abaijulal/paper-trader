/**
 * Monthly goals: up to three a month per paper account, like "+$500 realized"
 * or "a stop on every stock trade", graded from real trades as the month goes.
 */
import { type DailyPlan, marketDay, scorePlan } from "./dailyPlan";
import { formatMoney, formatSignedMoney } from "./format";
import { isTradingDay } from "./marketClock";
import { monthName, monthOf } from "./monthlyReport";
import type { KeyValueStorage, Trade } from "./portfolio";
import { closedTrades } from "./tradeStats";

export type GoalKind = "pnl" | "winRate" | "stops" | "planDays" | "maxLoss";

export interface Goal {
  id: string;
  kind: GoalKind;
  /** Dollars for pnl and maxLoss, a percent for winRate, days for planDays; unused for stops. */
  target: number;
}

export const MAX_GOALS = 3;
/** A win rate needs this many closed trades before it counts. */
export const WIN_RATE_MIN_TRADES = 10;

/** The kinds offered in the form, with what the number means. */
export const GOAL_KINDS: {
  kind: GoalKind;
  name: string;
  unit: "$" | "%" | "days" | "";
}[] = [
  { kind: "pnl", name: "Realized P&L at least", unit: "$" },
  { kind: "winRate", name: "Win rate at least", unit: "%" },
  { kind: "stops", name: "A stop on every stock trade", unit: "" },
  {
    kind: "planDays",
    name: "Days every plan rule kept, at least",
    unit: "days",
  },
  { kind: "maxLoss", name: "Biggest loss on one trade under", unit: "$" },
];

/**
 * Green when hit or on pace, yellow when close, red when behind or missed,
 * gray while there's nothing to judge yet.
 */
export type GoalStatus =
  "hit" | "on-track" | "close" | "behind" | "missed" | "waiting";

export interface GoalProgress {
  goal: Goal;
  /** "Make +$500 realized". */
  title: string;
  /** Where it stands, e.g. "−$69 · behind". */
  status: GoalStatus;
  value: string;
  /** How full the bar is, 0 to 1. */
  fraction: number;
  /** Where an even pace would put the bar now, 0 to 1; null when pace doesn't apply. */
  pace: number | null;
  /** One more line of help, or "". */
  detail: string;
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/** Every YYYY-MM-DD in a "YYYY-MM" month. */
function daysOf(month: string): string[] {
  const [year, number] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from(
    { length: count },
    (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
  );
}

/** Trading days in the month, and how many are left counting today. */
export function tradingDays(
  month: string,
  today: string,
): { total: number; left: number } {
  const days = daysOf(month).filter(isTradingDay);
  return {
    total: days.length,
    left: days.filter((day) => day >= today).length,
  };
}

/** How a goal stands in `month`, as of `nowMs`. Months before now are final. */
export function goalProgress(
  goal: Goal,
  trades: Trade[],
  plans: DailyPlan[],
  month: string,
  nowMs: number,
): GoalProgress {
  const today = marketDay(nowMs);
  const final = month < today.slice(0, 7);
  const days = tradingDays(month, final ? "9999" : today);
  /** Share of the month's trading days already over, for pace marks. */
  const elapsed = days.total ? (days.total - days.left) / days.total : 1;
  const closed = closedTrades(trades).filter(
    (trade) => monthOf(trade.closedAt) === month,
  );
  const base = { goal, pace: null, detail: "" };

  switch (goal.kind) {
    case "pnl": {
      const pnl = closed.reduce((sum, trade) => sum + trade.pnl, 0);
      const status: GoalStatus =
        pnl >= goal.target
          ? "hit"
          : final
            ? "missed"
            : pnl >= goal.target * elapsed
              ? "on-track"
              : pnl >= (goal.target * elapsed) / 2 && pnl > 0
                ? "close"
                : "behind";
      const perDay =
        !final && status !== "hit" && days.left > 0
          ? (goal.target - pnl) / days.left
          : null;
      return {
        ...base,
        title: `Make ${formatSignedMoney(goal.target)} realized`,
        status,
        value: formatSignedMoney(pnl),
        fraction: clamp(pnl / goal.target),
        pace: final ? null : elapsed,
        detail:
          perDay === null
            ? ""
            : `About ${formatSignedMoney(perDay)} a trading day from here (${plural(days.left, "day")} left). The gray mark is where an even pace would be.`,
      };
    }
    case "winRate": {
      const wins = closed.filter((trade) => trade.pnl > 0).length;
      const rate = closed.length ? (wins / closed.length) * 100 : null;
      const enough = closed.length >= WIN_RATE_MIN_TRADES;
      const meets = rate !== null && rate >= goal.target;
      const status: GoalStatus =
        rate === null
          ? final
            ? "missed"
            : "waiting"
          : final
            ? enough && meets
              ? "hit"
              : "missed"
            : meets
              ? enough
                ? "on-track"
                : "close"
              : rate >= goal.target - 10
                ? "close"
                : "behind";
      return {
        ...base,
        title: `Win rate ${goal.target}% or better (at least ${WIN_RATE_MIN_TRADES} trades)`,
        status,
        value:
          rate === null
            ? "No closed trades"
            : `${Math.round(rate)}% · ${enough ? plural(closed.length, "trade") : `${closed.length} of ${WIN_RATE_MIN_TRADES} trades so far`}`,
        fraction: clamp((rate ?? 0) / 100),
        pace: goal.target / 100,
        detail: "",
      };
    }
    case "stops": {
      // Stock trades opened this month, as the daily plan counts them.
      const opened = trades.filter(
        (trade) =>
          monthOf(trade.time) === month &&
          trade.realizedPnl === undefined &&
          !trade.note &&
          !trade.contract,
      );
      const withStop = opened.filter(
        (trade) => trade.stopLoss !== undefined,
      ).length;
      const missing = opened.length - withStop;
      const status: GoalStatus =
        missing > 0
          ? "missed"
          : opened.length === 0
            ? final
              ? "missed"
              : "waiting"
            : final
              ? "hit"
              : "on-track";
      return {
        ...base,
        title: "A stop on every stock trade",
        status,
        value:
          opened.length === 0
            ? "No stock trades yet"
            : `${withStop} of ${opened.length} with a stop`,
        fraction: opened.length ? withStop / opened.length : 0,
        detail:
          missing > 0
            ? `${plural(missing, "trade")} opened without a stop this month.`
            : "",
      };
    }
    case "planDays": {
      let kept = 0;
      for (const plan of plans.filter((p) => p.date.startsWith(month))) {
        const score = scorePlan(plan, trades);
        if (score.broken === 0 && score.opened > 0 && score.rules.length > 0) {
          kept++;
        }
      }
      const status: GoalStatus =
        kept >= goal.target
          ? "hit"
          : final
            ? "missed"
            : kept + days.left < goal.target
              ? "missed"
              : kept >= goal.target * elapsed
                ? "on-track"
                : "behind";
      return {
        ...base,
        title: `Keep every plan rule on ${plural(goal.target, "trading day")}`,
        status,
        value: `${kept} of ${goal.target} days`,
        fraction: clamp(kept / goal.target),
        pace: final ? null : elapsed,
        detail:
          status === "missed" && !final
            ? "Not enough trading days left this month to reach it."
            : "Write Today's plan before trading, then trade only by it.",
      };
    }
    case "maxLoss": {
      const worst = Math.max(0, ...closed.map((trade) => -trade.pnl));
      const status: GoalStatus =
        worst >= goal.target
          ? "missed"
          : closed.length === 0
            ? final
              ? "hit"
              : "waiting"
            : final
              ? "hit"
              : worst >= goal.target * 0.75
                ? "close"
                : "on-track";
      return {
        ...base,
        title: `Lose under ${formatMoney(goal.target)} on any one trade`,
        status,
        value:
          worst === 0
            ? "No losing trades"
            : `Biggest loss ${formatMoney(worst)}`,
        fraction: clamp(worst / goal.target),
        detail: "",
      };
    }
  }
}

/** Why a goal can't be added, or null if it can. */
export function goalProblem(
  kind: GoalKind,
  target: number,
  existing: Goal[],
): string | null {
  if (existing.length >= MAX_GOALS) {
    return `You can set up to ${MAX_GOALS} goals a month. Remove one first.`;
  }
  if (existing.some((goal) => goal.kind === kind)) {
    return "You already have a goal of that kind this month.";
  }
  if (kind === "stops") return null;
  if (!Number.isFinite(target) || target <= 0) {
    return "Enter a number above 0.";
  }
  if (kind === "winRate" && target > 100) {
    return "A win rate goal is a percent from 1 to 100.";
  }
  if (kind === "planDays" && !Number.isInteger(target)) {
    return "Enter a whole number of days.";
  }
  return null;
}

/** One goal for the monthly report: "✓ Make +$500.00 realized: +$612.00", or "… (on track)" mid-month. */
export function goalLine(progress: GoalProgress): string {
  const { status, title, value } = progress;
  if (status === "hit") return `✓ ${title}: ${value}`;
  if (status === "missed") return `✗ ${title}: ${value}`;
  return `○ ${title}: ${value} (${status === "on-track" ? "on track" : status})`;
}

// ---------- Saving: per account, by month ----------

export type GoalsByMonth = Record<string, Goal[]>;

const KINDS = new Set<string>(GOAL_KINDS.map((k) => k.kind));

export function loadGoals(
  storage: Pick<KeyValueStorage, "getItem">,
  key: string,
): GoalsByMonth {
  try {
    const saved: unknown = JSON.parse(storage.getItem(key) ?? "{}");
    if (typeof saved !== "object" || saved === null) return {};
    const result: GoalsByMonth = {};
    for (const [month, list] of Object.entries(saved)) {
      if (!/^\d{4}-\d{2}$/.test(month) || !Array.isArray(list)) continue;
      const goals = list.filter(
        (goal): goal is Goal =>
          typeof goal?.id === "string" &&
          KINDS.has(goal.kind) &&
          typeof goal.target === "number",
      );
      if (goals.length) result[month] = goals.slice(0, MAX_GOALS);
    }
    return result;
  } catch {
    return {};
  }
}

export function saveGoals(
  storage: KeyValueStorage,
  key: string,
  goals: GoalsByMonth,
): void {
  try {
    storage.setItem(key, JSON.stringify(goals));
  } catch {
    // Without storage, goals last until the page closes.
  }
}

/** The newest month before `month` that has goals, to copy from. */
export function previousGoals(
  goals: GoalsByMonth,
  month: string,
): { month: string; goals: Goal[] } | null {
  const earlier = Object.keys(goals)
    .filter((m) => m < month && goals[m].length > 0)
    .sort();
  const last = earlier[earlier.length - 1];
  return last ? { month: last, goals: goals[last] } : null;
}

/** "November goals". */
export const goalsHeading = (month: string) =>
  `${monthName(month).split(" ")[0]} goals`;
