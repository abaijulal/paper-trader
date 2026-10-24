import type { JournalEntry } from "./entries";
import { allTags, findTag, tagName } from "./tags";

/** One calendar day and the entries written on it. */
export interface Day {
  date: Date;
  key: string;
  entries: JournalEntry[];
  /** Average AI rating for the day, rounded; null if nothing was rated. */
  rating: number | null;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** A local-time key like "2026-10-13", so entries group by the day they were written where you are. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** The Monday that starts the week containing this date. */
export function startOfWeek(date: Date): Date {
  const day = startOfDay(date);
  const daysSinceMonday = (day.getDay() + 6) % 7;
  return addDays(day, -daysSinceMonday);
}

export function weekDates(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

export function groupByDay(
  entries: JournalEntry[],
): Map<string, JournalEntry[]> {
  const byDay = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    const key = dayKey(new Date(entry.createdAt));
    byDay.set(key, [...(byDay.get(key) ?? []), entry]);
  }
  return byDay;
}

export function averageRating(entries: JournalEntry[]): number | null {
  const ratings = entries.flatMap((entry) =>
    entry.reflection === undefined ? [] : [entry.reflection.rating],
  );
  if (ratings.length === 0) {
    return null;
  }
  return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
}

export function dayOf(date: Date, byDay: Map<string, JournalEntry[]>): Day {
  const key = dayKey(date);
  const entries = byDay.get(key) ?? [];
  const average = averageRating(entries);
  return {
    date,
    key,
    entries,
    rating: average === null ? null : Math.round(average),
  };
}

/**
 * Consecutive days with an entry, ending today. If there is no entry yet
 * today, the streak still counts up to yesterday, since the day isn't over.
 */
export function currentStreak(
  entries: JournalEntry[],
  today: Date = new Date(),
): number {
  const journaledDays = new Set(
    entries.map((entry) => dayKey(new Date(entry.createdAt))),
  );
  let day = startOfDay(today);
  if (!journaledDays.has(dayKey(day))) {
    day = addDays(day, -1);
  }
  let streak = 0;
  while (journaledDays.has(dayKey(day))) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/** The longest run of consecutive journaled days among these entries. */
export function longestStreak(entries: JournalEntry[]): number {
  const days = [
    ...new Set(entries.map((entry) => dayKey(new Date(entry.createdAt)))),
  ].sort();
  let longest = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of days) {
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    run =
      previous !== null && dayKey(addDays(previous, 1)) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return longest;
}

export const STREAK_MILESTONES = [7, 30, 100];

/** The milestone just reached when a streak grows, if any (so it's celebrated once). */
export function reachedMilestone(
  previousStreak: number,
  newStreak: number,
): number | null {
  return (
    STREAK_MILESTONES.find(
      (milestone) => previousStreak < milestone && newStreak >= milestone,
    ) ?? null
  );
}

export interface MonthSummary {
  daysJournaled: number;
  /** Days in the month up to today, so a month in progress isn't judged on days still to come. */
  daysSoFar: number;
  averageRating: number | null;
  bestStreak: number;
}

export function monthSummary(
  entries: JournalEntry[],
  year: number,
  month: number,
  today: Date = new Date(),
): MonthSummary {
  const inMonth = entries.filter((entry) => {
    const date = new Date(entry.createdAt);
    return date.getFullYear() === year && date.getMonth() === month;
  });
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const isCurrentMonth =
    today.getFullYear() === year && today.getMonth() === month;
  return {
    daysJournaled: groupByDay(inMonth).size,
    daysSoFar: isCurrentMonth ? today.getDate() : daysInMonth,
    averageRating: averageRating(inMonth),
    bestStreak: longestStreak(inMonth),
  };
}

/** Calendar cells for a month, Monday first, with nulls for the blanks before day 1 and after the last day. */
export function monthCells(year: number, month: number): (Date | null)[] {
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array(leadingBlanks).fill(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export interface WeekRecap {
  days: Day[];
  daysJournaled: number;
  averageRating: number | null;
  bestDay: Day | null;
  /** The tag used on the most days this week. */
  topTag: string | null;
  insight: string;
}

function dayHasTag(day: Day, tagId: string): boolean {
  return day.entries.some((entry) => entry.tags?.includes(tagId) ?? false);
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Finds the tag whose days were rated most differently from the rest, if the gap is at least a point. */
function tagInsight(ratedDays: Day[]): string | null {
  let best: { text: string; gap: number } | null = null;
  for (const tag of allTags()) {
    const withTag = ratedDays.filter((day) => dayHasTag(day, tag.id));
    const withoutTag = ratedDays.filter((day) => !dayHasTag(day, tag.id));
    if (withTag.length < 2 || withoutTag.length < 1) {
      continue;
    }
    const withAverage = mean(withTag.map((day) => day.rating as number));
    const withoutAverage = mean(withoutTag.map((day) => day.rating as number));
    const gap = Math.abs(withAverage - withoutAverage);
    if (gap >= 1 && (best === null || gap > best.gap)) {
      best = {
        gap,
        text: `Days tagged ${tagName(tag)} averaged ${withAverage.toFixed(1)}, vs ${withoutAverage.toFixed(1)} on other days.`,
      };
    }
  }
  return best?.text ?? null;
}

export function weekRecap(entries: JournalEntry[], weekStart: Date): WeekRecap {
  const byDay = groupByDay(entries);
  const days = weekDates(weekStart).map((date) => dayOf(date, byDay));
  const journaled = days.filter((day) => day.entries.length > 0);
  const ratedDays = days.filter((day) => day.rating !== null);

  let bestDay: Day | null = null;
  for (const day of ratedDays) {
    if (bestDay === null || (day.rating ?? 0) > (bestDay.rating ?? 0)) {
      bestDay = day;
    }
  }

  let topTag: string | null = null;
  let topTagDays = 0;
  for (const tag of allTags()) {
    const count = journaled.filter((day) => dayHasTag(day, tag.id)).length;
    if (count > topTagDays) {
      topTag = tag.id;
      topTagDays = count;
    }
  }

  let insight = tagInsight(ratedDays);
  if (insight === null) {
    if (journaled.length === 0) {
      insight = "No entries this week yet. Record one today to get started.";
    } else if (journaled.length < 4) {
      insight = "Journal on a few more days this week to see how it compares.";
    } else {
      insight =
        "A steady week. Tag your days so the app can spot what makes the good ones good.";
    }
  }

  return {
    days,
    daysJournaled: journaled.length,
    averageRating: averageRating(journaled.flatMap((day) => day.entries)),
    bestDay,
    topTag,
    insight,
  };
}

export function formatDayLabel(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Plain-text recap for sharing, e.g. in a message to a friend. */
export function recapShareText(recap: WeekRecap): string {
  const first = recap.days[0].date;
  const last = recap.days[6].date;
  const range = `${first.toLocaleDateString(undefined, { month: "short", day: "numeric" })}–${last.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  const parts = [`My week (${range}):`];
  if (recap.averageRating !== null) {
    parts.push(
      `averaged ${recap.averageRating.toFixed(1)}/10 over ${recap.daysJournaled} journaled days.`,
    );
  } else {
    parts.push(`journaled ${recap.daysJournaled} of 7 days.`);
  }
  if (recap.bestDay !== null) {
    parts.push(
      `Best day: ${recap.bestDay.date.toLocaleDateString(undefined, { weekday: "long" })} (${recap.bestDay.rating}/10).`,
    );
  }
  const tag = recap.topTag === null ? undefined : findTag(recap.topTag);
  if (tag !== undefined) {
    parts.push(`Most common: ${tagName(tag)}.`);
  }
  return parts.join(" ");
}
