import { describe, expect, it } from "vitest";
import {
  currentStreak,
  dayKey,
  longestStreak,
  monthCells,
  monthSummary,
  reachedMilestone,
  startOfWeek,
  weekRecap,
} from "./days";
import type { JournalEntry } from "./entries";
import { dailyReminderCalendar } from "./reminder";

/** An entry written at 9 PM local time on the given day of October 2026. */
function entryOn(day: number, rating?: number, tags?: string[]): JournalEntry {
  const entry: JournalEntry = {
    id: `entry-${day}`,
    createdAt: new Date(2026, 9, day, 21, 0).toISOString(),
    text: `Entry for October ${day}`,
  };
  if (rating !== undefined) {
    entry.reflection = { rating, summary: "Summary", reply: "Reply" };
  }
  if (tags !== undefined) {
    entry.tags = tags;
  }
  return entry;
}

describe("streaks", () => {
  const entries = [entryOn(13), entryOn(12), entryOn(11), entryOn(9)];

  it("counts consecutive days ending today", () => {
    expect(currentStreak(entries, new Date(2026, 9, 13, 22))).toBe(3);
  });

  it("keeps yesterday's streak alive before today's entry", () => {
    expect(currentStreak(entries, new Date(2026, 9, 14, 8))).toBe(3);
  });

  it("resets after a missed day", () => {
    expect(currentStreak(entries, new Date(2026, 9, 15, 8))).toBe(0);
  });

  it("is zero with no entries", () => {
    expect(currentStreak([])).toBe(0);
  });

  it("remembers the longest streak even after it breaks", () => {
    const history = [
      entryOn(1),
      entryOn(2),
      entryOn(3),
      entryOn(4),
      entryOn(8),
      entryOn(9),
    ];
    expect(longestStreak(history)).toBe(4);
  });

  it("celebrates a milestone only when it is first reached", () => {
    expect(reachedMilestone(6, 7)).toBe(7);
    expect(reachedMilestone(7, 8)).toBeNull();
    expect(reachedMilestone(29, 30)).toBe(30);
  });
});

describe("weeks and months", () => {
  it("starts weeks on Monday", () => {
    // October 13, 2026 is a Tuesday and October 18 a Sunday.
    expect(dayKey(startOfWeek(new Date(2026, 9, 13)))).toBe("2026-10-12");
    expect(dayKey(startOfWeek(new Date(2026, 9, 18)))).toBe("2026-10-12");
  });

  it("lays out October 2026 starting on a Thursday", () => {
    const cells = monthCells(2026, 9);
    expect(cells.slice(0, 3)).toEqual([null, null, null]);
    expect(cells[3]?.getDate()).toBe(1);
    expect(cells.length % 7).toBe(0);
  });
});

describe("month summary", () => {
  it("counts days journaled so far this month and the best streak", () => {
    const summary = monthSummary(
      [entryOn(9, 6), entryOn(10, 8), entryOn(12, 7)],
      2026,
      9,
      new Date(2026, 9, 13),
    );
    expect(summary).toEqual({
      daysJournaled: 3,
      daysSoFar: 13,
      averageRating: 7,
      bestStreak: 2,
    });
  });
});

describe("weekly recap", () => {
  const weekStart = new Date(2026, 9, 12);

  it("finds the average, best day, and most common tag", () => {
    const recap = weekRecap(
      [entryOn(12, 6, ["gym"]), entryOn(13, 9, ["gym", "social"])],
      weekStart,
    );
    expect(recap.daysJournaled).toBe(2);
    expect(recap.averageRating).toBe(7.5);
    expect(recap.bestDay?.key).toBe("2026-10-13");
    expect(recap.topTag).toBe("gym");
  });

  it("points out a tag that goes with better days", () => {
    const recap = weekRecap(
      [
        entryOn(12, 8, ["gym"]),
        entryOn(13, 9, ["gym"]),
        entryOn(14, 5),
        entryOn(15, 6),
      ],
      weekStart,
    );
    expect(recap.insight).toBe(
      "Days tagged 🏋️ Gym averaged 8.5, vs 5.5 on other days.",
    );
  });

  it("handles an empty week", () => {
    const recap = weekRecap([], weekStart);
    expect(recap.daysJournaled).toBe(0);
    expect(recap.averageRating).toBeNull();
    expect(recap.bestDay).toBeNull();
  });
});

describe("daily reminder", () => {
  it("makes a calendar event that repeats every day at the chosen time", () => {
    const calendar = dailyReminderCalendar("21:30", new Date(2026, 9, 13));
    expect(calendar).toContain("DTSTART:20261013T213000");
    expect(calendar).toContain("RRULE:FREQ=DAILY");
  });
});
