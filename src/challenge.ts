import type { Snapshot } from "./equityHistory";
import type { KeyValueStorage } from "./portfolio";

export type ChallengeLevel = "easy" | "standard" | "hard";

export interface ChallengeRules {
  name: string;
  /** Gain that passes, e.g. 0.08 for +8%. */
  target: number;
  /** Fall from the highest value since the start that fails it. */
  maxDrawdown: number;
  /** Fall from the day's starting value that fails it. */
  dailyLoss: number;
  days: number;
}

export const CHALLENGE_LEVELS: Record<ChallengeLevel, ChallengeRules> = {
  easy: {
    name: "Easy",
    target: 0.06,
    maxDrawdown: 0.08,
    dailyLoss: 0.03,
    days: 30,
  },
  standard: {
    name: "Standard",
    target: 0.08,
    maxDrawdown: 0.05,
    dailyLoss: 0.02,
    days: 30,
  },
  hard: {
    name: "Hard",
    target: 0.1,
    maxDrawdown: 0.04,
    dailyLoss: 0.015,
    days: 20,
  },
};

const DAY_MS = 86_400_000;

/**
 * One challenge, with its running record saved as it goes: the account's
 * value history only keeps a few days, so the highest value and the day's
 * starting value can't be looked up later.
 */
export interface Challenge {
  level: ChallengeLevel;
  /** Milliseconds since 1970. */
  startedAt: number;
  startValue: number;
  /** Highest account value since the start. */
  peak: number;
  /** The local date (YYYY-MM-DD) of the last value seen, and the value that day started from. */
  day: string;
  dayStartValue: number;
  lastValue: number;
  /** Time of the last value checked, so each value is checked once. */
  checkedThrough: number;
  endedAt?: number;
  outcome?: "passed" | "failed";
  /** What happened, in a sentence. */
  reason?: string;
}

/** The local calendar date of a time, YYYY-MM-DD. */
export function localDay(time: number): string {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startChallenge(
  level: ChallengeLevel,
  value: number,
  now: number,
): Challenge {
  return {
    level,
    startedAt: now,
    startValue: value,
    peak: value,
    day: localDay(now),
    dayStartValue: value,
    lastValue: value,
    checkedThrough: now,
  };
}

const percent = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;
const money = (value: number) =>
  `$${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/**
 * Checks every account value since the last check, in time order, against
 * the rules. The first rule reached decides it: the target passes, a big
 * drop from the peak or a big loss in one day fails. With no decision by
 * the last day, time runs out. Finished challenges don't change.
 */
export function advanceChallenge(
  challenge: Challenge,
  values: Snapshot[],
  now: number,
): Challenge {
  if (challenge.outcome) return challenge;
  const rules = CHALLENGE_LEVELS[challenge.level];
  const deadline = challenge.startedAt + rules.days * DAY_MS;
  let next = { ...challenge };
  const fresh = values
    .filter(
      (point) =>
        point.time > challenge.checkedThrough && point.time <= deadline,
    )
    .sort((a, b) => a.time - b.time);
  for (const { time, value } of fresh) {
    const day = localDay(time);
    if (day !== next.day) {
      next = { ...next, day, dayStartValue: next.lastValue };
    }
    const peak = Math.max(next.peak, value);
    next = { ...next, peak, lastValue: value, checkedThrough: time };
    const gain = value / next.startValue - 1;
    const drawdown = 1 - value / peak;
    const dayLoss = 1 - value / next.dayStartValue;
    if (gain >= rules.target) {
      return {
        ...next,
        endedAt: time,
        outcome: "passed",
        reason: `Reached +${percent(gain)}, past the +${percent(rules.target)} target.`,
      };
    }
    if (drawdown >= rules.maxDrawdown) {
      return {
        ...next,
        endedAt: time,
        outcome: "failed",
        reason: `Fell ${percent(drawdown)} from your high of ${money(peak)}; the limit is ${percent(rules.maxDrawdown)}.`,
      };
    }
    if (dayLoss >= rules.dailyLoss) {
      return {
        ...next,
        endedAt: time,
        outcome: "failed",
        reason: `Lost ${percent(dayLoss)} in one day; the limit is ${percent(rules.dailyLoss)}.`,
      };
    }
  }
  if (now >= deadline) {
    const gain = next.lastValue / next.startValue - 1;
    return {
      ...next,
      endedAt: deadline,
      outcome: "failed",
      reason: `Time ran out at ${gain >= 0 ? "+" : ""}${percent(gain)}, short of the +${percent(rules.target)} target.`,
    };
  }
  return next;
}

/** Ends a challenge on request. */
export function giveUp(challenge: Challenge, now: number): Challenge {
  if (challenge.outcome) return challenge;
  return {
    ...challenge,
    endedAt: now,
    outcome: "failed",
    reason: "You ended it early.",
  };
}

/** How the challenge stands, as shares of each limit (0 to 1) for the bars. */
export interface ChallengeProgress {
  gain: number;
  /** Gain as a share of the target (0 when down). */
  toTarget: number;
  drawdown: number;
  /** Drawdown as a share of the limit. */
  toDrawdownLimit: number;
  /** Today's loss so far (0 when up on the day). */
  dayLoss: number;
  toDailyLimit: number;
  /** Day number (1 on the first day) and days left. */
  day: number;
  daysLeft: number;
}

export function challengeProgress(
  challenge: Challenge,
  now: number,
): ChallengeProgress {
  const rules = CHALLENGE_LEVELS[challenge.level];
  const gain = challenge.lastValue / challenge.startValue - 1;
  const drawdown = Math.max(0, 1 - challenge.lastValue / challenge.peak);
  const today = localDay(challenge.endedAt ?? now) === challenge.day;
  const dayLoss = today
    ? Math.max(0, 1 - challenge.lastValue / challenge.dayStartValue)
    : 0;
  const elapsed = Math.floor(
    ((challenge.endedAt ?? now) - challenge.startedAt) / DAY_MS,
  );
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return {
    gain,
    toTarget: clamp(gain / rules.target),
    drawdown,
    toDrawdownLimit: clamp(drawdown / rules.maxDrawdown),
    dayLoss,
    toDailyLimit: clamp(dayLoss / rules.dailyLoss),
    day: Math.min(rules.days, elapsed + 1),
    daysLeft: Math.max(0, rules.days - elapsed),
  };
}

const BASE_KEY = "paper-challenge-v1";
const KEPT = 20;

/** Newest first; the first one is in play when it has no outcome. */
export function loadChallenges(
  storage: KeyValueStorage,
  key = BASE_KEY,
): Challenge[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (item): item is Challenge =>
            typeof item?.level === "string" &&
            item.level in CHALLENGE_LEVELS &&
            Number.isFinite(item?.startValue) &&
            Number.isFinite(item?.peak) &&
            Number.isFinite(item?.lastValue),
        )
      : [];
  } catch {
    return [];
  }
}

export function saveChallenges(
  storage: KeyValueStorage,
  challenges: Challenge[],
  key = BASE_KEY,
): void {
  try {
    storage.setItem(key, JSON.stringify(challenges.slice(0, KEPT)));
  } catch {
    // Kept until the page closes.
  }
}
