import { activitySince } from "./lessons";
import type { Account } from "./portfolio";

/**
 * Beginner mode's levels (chosen by Advait on 11/12): Beginner starts with a
 * plain chart and ticket and unlocks the rest from what you actually do.
 * Advanced shows everything, as before.
 */

/** A level number, or "advanced" for what Beginner never shows. */
export type Tier = 1 | 2 | 3 | 4 | "advanced";

export interface Level {
  level: 1 | 2 | 3 | 4;
  name: string;
  /** What to do to reach this level, for the Next unlock card. */
  goal: string;
  /** What it adds, for the card and the popup. */
  unlocks: string;
}

export const LEVELS: Level[] = [
  {
    level: 1,
    name: "First steps",
    goal: "",
    unlocks: "the chart, Buy and Sell, and a stop loss",
  },
  {
    level: 2,
    name: "Chart tools",
    goal: "Buy a stock, then sell it",
    unlocks:
      "Indicators, the watchlist, limit orders, take profit, and Practice",
  },
  {
    level: 3,
    name: "Trader",
    goal: "Make 3 trades with a stop loss",
    unlocks:
      "Analysis, Future, trailing stops, Fib, lines, alerts, setups and the checklist, and What if?",
  },
  {
    level: 4,
    name: "Explorer",
    goal: "Close 5 trades",
    unlocks:
      "Ideas, Sentiment, Time machine, Strategies, bar replay, Compare, and more charts",
  },
];

/** Sidebar pages that Beginner hides until a level (pages not listed are always shown). */
export const PAGE_TIERS: Record<string, Tier> = {
  practice: 2,
  analysis: 3,
  future: 3,
  strategies: 4,
  suggestions: 4,
  time: 4,
  sentiment: 4,
  options: "advanced",
};

/** Where Beginner stands: the level reached and progress toward the next. */
export interface LevelProgress {
  level: 1 | 2 | 3 | 4;
  next: { level: Level; done: number; needed: number } | null;
}

/** The level an account has reached, from its stock trades (not options). */
export function levelProgress(account: Account): LevelProgress {
  const { trades, closed } = activitySince(account, 0);
  const withStop = trades.filter(
    (trade) => trade.realizedPnl === undefined && trade.stopLoss !== undefined,
  ).length;
  const steps = [
    { done: closed.length, needed: 1 },
    { done: withStop, needed: 3 },
    { done: closed.length, needed: 5 },
  ];
  let level: LevelProgress["level"] = 1;
  for (const step of steps) {
    if (step.done < step.needed) {
      return {
        level,
        next: { level: LEVELS[level], ...step },
      };
    }
    level = (level + 1) as LevelProgress["level"];
  }
  return { level, next: null };
}

/** Whether Beginner hides something of this tier at this level. */
export function isLocked(
  tier: Tier,
  mode: "beginner" | "advanced",
  level: number,
): boolean {
  if (mode === "advanced") return false;
  return tier === "advanced" || tier > level;
}

/** Sent on `window` whenever what's locked changes, so widgets can reset hidden choices. */
export const UNLOCKS_EVENT = "paper-unlocks-change";

/** Whether Beginner hides things of this tier right now (read from the page). */
export const tierLocked = (tier: Tier) =>
  document.body.classList.contains(`locked-${tier}`);
