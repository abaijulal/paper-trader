import { outcomeOf, type MatchDay } from "./botRival";
import { type DailyResult, dailyStats } from "./dailyChart";
import { type GameStats, NEW_STATS } from "./guessGame";
import type { Trade } from "./portfolio";
import { reportCard, weekStartOf } from "./reportCard";
import { type ClosedTrade, closedTrades } from "./tradeStats";

/** Everything badges are judged on, gathered from what the app saves. */
export interface BadgeFacts {
  /** Newest first, as the account keeps them. */
  trades: Trade[];
  daily: DailyResult[];
  endless: GameStats;
  hardPatterns: GameStats;
  botMatches: MatchDay[];
  /** Finished Time machine runs: how far ahead of buy-and-hold each ended. */
  timeRuns: { scenarioId: string; edge: number }[];
  usedWhatIf: boolean;
}

export interface Badge {
  id: string;
  title: string;
  /** How to earn it, in a short line. */
  how: string;
  group: "Trading" | "Discipline" | "Practice" | "Explorer";
  icon: string;
  earned: (facts: BadgeFacts, closed: ClosedTrade[]) => boolean;
}

/** Opening stock trades (buys, or sells that start a short), oldest first. */
const opens = (trades: Trade[]) =>
  trades
    .filter((trade) => !trade.contract && trade.realizedPnl === undefined)
    .reverse();

/** True if `count` opening trades in a row had a stop loss. */
function stopStreak(trades: Trade[], count: number): boolean {
  let run = 0;
  for (const trade of opens(trades)) {
    run = trade.stopLoss !== undefined ? run + 1 : 0;
    if (run >= count) return true;
  }
  return false;
}

/** True if any week with at least 3 trades got an overall A. */
function straightAWeek(trades: Trade[]): boolean {
  const weeks = new Set(trades.map((trade) => weekStartOf(trade.time)));
  return [...weeks].some((week) => {
    const card = reportCard(trades, week);
    return card.trades >= 3 && card.overall === "A";
  });
}

export const BADGES: Badge[] = [
  {
    id: "first-trade",
    title: "First trade",
    how: "Make any trade.",
    group: "Trading",
    icon: "🎯",
    earned: (f) => f.trades.length > 0,
  },
  {
    id: "first-stop",
    title: "Safety net",
    how: "Buy with a stop loss set.",
    group: "Trading",
    icon: "🛡️",
    earned: (f) =>
      opens(f.trades).some((trade) => trade.stopLoss !== undefined),
  },
  {
    id: "target-hit",
    title: "Bullseye",
    how: "Have a take-profit target fill for you.",
    group: "Trading",
    icon: "🏹",
    earned: (_f, closed) => closed.some((trade) => trade.exit === "target"),
  },
  {
    id: "first-short",
    title: "Bear",
    how: "Short a stock (sell one you don't own).",
    group: "Trading",
    icon: "🐻",
    earned: (f) => opens(f.trades).some((trade) => trade.side === "sell"),
  },
  {
    id: "ten-trades",
    title: "Getting busy",
    how: "Make 10 trades.",
    group: "Trading",
    icon: "🔟",
    earned: (f) => f.trades.length >= 10,
  },
  {
    id: "stop-streak",
    title: "Always protected",
    how: "Set a stop loss on 5 new trades in a row.",
    group: "Discipline",
    icon: "🔒",
    earned: (f) => stopStreak(f.trades, 5),
  },
  {
    id: "straight-a",
    title: "Straight A's",
    how: "Get an overall A on the weekly report card (at least 3 trades).",
    group: "Discipline",
    icon: "📝",
    earned: (f) => straightAWeek(f.trades),
  },
  {
    id: "full-checklist",
    title: "By the book",
    how: "Tick all 4 items on the pre-trade checklist before a trade.",
    group: "Discipline",
    icon: "✅",
    earned: (f) => f.trades.some((trade) => trade.checklist?.length === 4),
  },
  {
    id: "daily-streak",
    title: "On a roll",
    how: "Get the Daily chart right 3 days in a row.",
    group: "Practice",
    icon: "🔥",
    earned: (f) => dailyStats(f.daily).streak >= 3,
  },
  {
    id: "endless-ten",
    title: "Chart reader",
    how: "Get 10 right in Endless (Practice).",
    group: "Practice",
    icon: "📈",
    earned: (f) => f.endless.correct >= 10,
  },
  {
    id: "hard-pattern",
    title: "Pattern pro",
    how: "Get a Hard pattern right: the candle and the name.",
    group: "Practice",
    icon: "🕯️",
    earned: (f) => f.hardPatterns.correct >= 1,
  },
  {
    id: "beat-bot",
    title: "Bot beater",
    how: "Finish a day ahead of a bot in Beat the bot.",
    group: "Explorer",
    icon: "🤖",
    earned: (f) => f.botMatches.some((day) => outcomeOf(day) === "win"),
  },
  {
    id: "time-traveler",
    title: "Time traveler",
    how: "Finish a Time machine stretch.",
    group: "Explorer",
    icon: "⏳",
    earned: (f) => f.timeRuns.length > 0,
  },
  {
    id: "beat-history",
    title: "Beat history",
    how: "Beat buy-and-hold on a Time machine stretch.",
    group: "Explorer",
    icon: "🏆",
    earned: (f) => f.timeRuns.some((run) => run.edge > 0),
  },
  {
    id: "what-if",
    title: "Second look",
    how: "Open What if? on a closed trade in the Log.",
    group: "Explorer",
    icon: "🔍",
    earned: (f) => f.usedWhatIf,
  },
];

/** Badges the facts earn that aren't in `earned` yet (earned ones stay earned). */
export function newBadges(facts: BadgeFacts, earned: Set<string>): Badge[] {
  const closed = closedTrades(facts.trades.filter((trade) => !trade.contract));
  return BADGES.filter(
    (badge) => !earned.has(badge.id) && badge.earned(facts, closed),
  );
}

export const EMPTY_FACTS: BadgeFacts = {
  trades: [],
  daily: [],
  endless: NEW_STATS,
  hardPatterns: NEW_STATS,
  botMatches: [],
  timeRuns: [],
  usedWhatIf: false,
};

// ---------- Saving ----------

const EARNED_KEY = "paper-badges-v1";
const TIME_RUNS_KEY = "paper-time-results-v1";
const WHAT_IF_KEY = "paper-what-if-used-v1";

export function loadEarned(storage: Pick<Storage, "getItem">): Set<string> {
  try {
    const saved: unknown = JSON.parse(storage.getItem(EARNED_KEY) ?? "[]");
    const known = new Set(BADGES.map((badge) => badge.id));
    return new Set(
      Array.isArray(saved) ? saved.filter((id) => known.has(id)) : [],
    );
  } catch {
    return new Set();
  }
}

export function saveEarned(
  storage: Pick<Storage, "setItem">,
  earned: Set<string>,
): void {
  try {
    storage.setItem(EARNED_KEY, JSON.stringify([...earned]));
  } catch {
    // Badges come back when they're earned again.
  }
}

/** Remembers a finished Time machine run, for the Time machine badges. */
export function recordTimeRun(
  storage: Pick<Storage, "getItem" | "setItem">,
  scenarioId: string,
  edge: number,
): void {
  try {
    const saved: unknown = JSON.parse(storage.getItem(TIME_RUNS_KEY) ?? "[]");
    const runs = Array.isArray(saved) ? saved : [];
    storage.setItem(
      TIME_RUNS_KEY,
      JSON.stringify([...runs, { scenarioId, edge }].slice(-50)),
    );
  } catch {
    // Not saved; the badge waits for the next finished run.
  }
}

/** Remembers that the What if review was opened. */
export function recordWhatIf(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(WHAT_IF_KEY, "yes");
  } catch {
    // Not saved; the badge waits for the next review.
  }
}

/** Reads the parts of the facts that aren't the account or game scores. */
export function loadExtraFacts(storage: Pick<Storage, "getItem">): {
  timeRuns: BadgeFacts["timeRuns"];
  usedWhatIf: boolean;
} {
  try {
    const saved: unknown = JSON.parse(storage.getItem(TIME_RUNS_KEY) ?? "[]");
    return {
      timeRuns: Array.isArray(saved)
        ? saved.filter(
            (run) =>
              typeof run?.scenarioId === "string" &&
              typeof run?.edge === "number",
          )
        : [],
      usedWhatIf: storage.getItem(WHAT_IF_KEY) === "yes",
    };
  } catch {
    return { timeRuns: [], usedWhatIf: false };
  }
}
