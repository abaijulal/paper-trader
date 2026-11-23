import type { KeyValueStorage, Trade } from "./portfolio";

const STORAGE_KEY = "paper-daily-plan-v1";
/** Plans older than this many days are dropped when saving. */
const KEEP_DAYS = 30;

/** What the trader decided before trading, for one market day. Empty rules aren't graded. */
export interface DailyPlan {
  /** The New York market day, YYYY-MM-DD. */
  date: string;
  /** The only stocks to trade; empty means any. */
  symbols: string[];
  /** The setup every stock trade should be tagged with; "" means any. */
  setup: string;
  maxTrades: number | null;
  /** The most to lose on one trade, in dollars. */
  maxLoss: number | null;
  /** Every stock trade opens with a stop loss. */
  requireStop: boolean;
  /** Anything else, in the trader's words. */
  note: string;
}

export type RuleStatus = "kept" | "broken" | "waiting";

export interface RuleResult {
  name: string;
  status: RuleStatus;
  detail: string;
}

export interface PlanScore {
  rules: RuleResult[];
  kept: number;
  broken: number;
  /** Trades opened that day. */
  opened: number;
}

const newYorkDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The New York market day a time falls on, YYYY-MM-DD. */
export const marketDay = (time: number) => newYorkDay.format(time);

/** "aapl, tsla nvda" becomes ["AAPL", "TSLA", "NVDA"], without repeats. */
export function parseSymbols(text: string): string[] {
  return [
    ...new Set(
      text
        .toUpperCase()
        .split(/[\s,]+/)
        .filter((symbol) => /^[A-Z][A-Z.-]{0,9}$/.test(symbol)),
    ),
  ];
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Grades a plan against that day's trades. A trade "opens" when it starts or adds
 * to a position (no locked-in profit); the stop and setup rules look at stock
 * trades only, since options can't carry them.
 */
export function scorePlan(plan: DailyPlan, trades: Trade[]): PlanScore {
  const today = trades.filter((trade) => marketDay(trade.time) === plan.date);
  const opened = today.filter(
    (trade) => trade.realizedPnl === undefined && !trade.note,
  );
  const openedStocks = opened.filter((trade) => !trade.contract);
  const closed = today.filter((trade) => trade.realizedPnl !== undefined);
  const rules: RuleResult[] = [];

  /** A rule about trades opened: waiting until there's one to judge. */
  const judge = (
    name: string,
    judged: Trade[],
    breakers: Trade[],
    keptText: string,
    brokenText: (symbols: string) => string,
  ) => {
    const symbols = [...new Set(breakers.map((trade) => trade.symbol))].join(
      ", ",
    );
    const status: RuleStatus =
      breakers.length > 0 ? "broken" : judged.length > 0 ? "kept" : "waiting";
    rules.push({
      name,
      status,
      detail:
        status === "broken"
          ? brokenText(symbols)
          : status === "kept"
            ? keptText
            : "No trades to judge yet.",
    });
  };

  if (plan.symbols.length > 0) {
    judge(
      `Only trade ${plan.symbols.join(", ")}`,
      opened,
      opened.filter((trade) => !plan.symbols.includes(trade.symbol)),
      "Every trade was in a planned stock.",
      (symbols) => `Off the plan: ${symbols}.`,
    );
  }
  if (plan.setup) {
    judge(
      `Only take the "${plan.setup}" setup`,
      openedStocks,
      openedStocks.filter((trade) => trade.setup !== plan.setup),
      "Every stock trade was tagged with it.",
      (symbols) => `Tagged differently or not at all: ${symbols}.`,
    );
  }
  if (plan.requireStop) {
    judge(
      "Every stock trade has a stop loss",
      openedStocks,
      openedStocks.filter((trade) => trade.stopLoss === undefined),
      "Every stock trade opened with a stop.",
      (symbols) => `Opened without a stop: ${symbols}.`,
    );
  }
  if (plan.maxTrades !== null) {
    rules.push({
      name: `At most ${plural(plan.maxTrades, "trade")}`,
      // Staying under a limit holds from the first minute; it can only break.
      status: opened.length > plan.maxTrades ? "broken" : "kept",
      detail: `${plural(opened.length, "trade")} opened so far.`,
    });
  }
  if (plan.maxLoss !== null) {
    const limit = plan.maxLoss;
    const worst = Math.min(0, ...closed.map((trade) => trade.realizedPnl ?? 0));
    rules.push({
      name: `Lose no more than $${limit.toFixed(0)} on a trade`,
      status:
        worst < -limit ? "broken" : closed.length > 0 ? "kept" : "waiting",
      detail:
        closed.length === 0
          ? "No closed trades yet."
          : worst < 0
            ? `Biggest loss: $${(-worst).toFixed(2)}.`
            : "No losing trades.",
    });
  }
  return {
    rules,
    kept: rules.filter((rule) => rule.status === "kept").length,
    broken: rules.filter((rule) => rule.status === "broken").length,
    opened: opened.length,
  };
}

/** One line for the result: how many rules held. */
export function scoreSummary(score: PlanScore): string {
  if (score.rules.length === 0) {
    return "No rules set: add at least one to be graded.";
  }
  if (score.opened === 0 && score.broken === 0) {
    return "Plan set. It's graded as you trade.";
  }
  if (score.broken === 0) {
    return `On plan: ${score.kept} of ${score.rules.length} rules kept so far.`;
  }
  return `${score.kept} of ${score.rules.length} rules kept, ${score.broken} broken.`;
}

type SavedPlans = Record<string, DailyPlan>;

function loadPlans(storage: KeyValueStorage): SavedPlans {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved)
      ? saved
      : {};
  } catch {
    // A damaged save reads as no plans rather than breaking Home.
    return {};
  }
}

export function loadPlan(
  storage: KeyValueStorage,
  date: string,
): DailyPlan | null {
  return loadPlans(storage)[date] ?? null;
}

/** The most recent plan from before `date`, to show how the last one went. */
export function previousPlan(
  storage: KeyValueStorage,
  date: string,
): DailyPlan | null {
  const plans = loadPlans(storage);
  const earlier = Object.keys(plans)
    .filter((day) => day < date)
    .sort();
  const last = earlier[earlier.length - 1];
  return last ? plans[last] : null;
}

/** Saves the plan for its day, keeping only the most recent `KEEP_DAYS` plans. */
export function savePlan(storage: KeyValueStorage, plan: DailyPlan): void {
  const plans = { ...loadPlans(storage), [plan.date]: plan };
  const kept = Object.keys(plans).sort().slice(-KEEP_DAYS);
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify(Object.fromEntries(kept.map((day) => [day, plans[day]]))),
  );
}

/** Every saved plan, oldest first. */
export function allPlans(storage: KeyValueStorage): DailyPlan[] {
  return Object.values(loadPlans(storage)).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

/** How one planned day went: every rule kept, one broken, or no trades to judge. */
export type DayMark = "kept" | "broken" | "idle";

export interface PlanDay {
  date: string;
  mark: DayMark;
  kept: number;
  rules: number;
}

/** Days between two YYYY-MM-DD dates. */
const dayGap = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

/**
 * The planned days in the `days` before and including `today`, oldest first.
 * A day is kept when trades were made and no rule broke, broken when any rule
 * broke, and idle with no trades (or no rules) to judge.
 */
export function planHistory(
  plans: DailyPlan[],
  trades: Trade[],
  today: string,
  days = 14,
): PlanDay[] {
  return plans
    .filter((plan) => {
      const gap = dayGap(plan.date, today);
      return gap >= 0 && gap < days;
    })
    .map((plan) => {
      const score = scorePlan(plan, trades);
      const mark: DayMark =
        score.broken > 0
          ? "broken"
          : score.opened > 0 && score.rules.length > 0
            ? "kept"
            : "idle";
      return {
        date: plan.date,
        mark,
        kept: score.kept,
        rules: score.rules.length,
      };
    });
}

/**
 * Planned days in a row, counting back from the newest, where every rule was
 * kept. Idle days (no trades) neither add to it nor end it; a broken day ends it.
 */
export function planStreak(history: PlanDay[]): number {
  let streak = 0;
  for (const day of [...history].reverse()) {
    if (day.mark === "broken") break;
    if (day.mark === "kept") streak++;
  }
  return streak;
}

/** Forgets the plan for one day. */
export function clearPlan(storage: KeyValueStorage, date: string): void {
  const plans = loadPlans(storage);
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify(
      Object.fromEntries(Object.entries(plans).filter(([day]) => day !== date)),
    ),
  );
}
