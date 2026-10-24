import { describe, expect, it } from "vitest";
import type { JournalEntry } from "./entries";
import { extractFactors, factorsOf, findPatterns } from "./patterns";
import { parseReflection } from "./reflection";

function ratedEntry(day: number, rating: number, text: string): JournalEntry {
  return {
    id: `entry-${day}`,
    createdAt: new Date(2026, 9, day, 21).toISOString(),
    text,
    reflection: { rating, summary: "Summary", reply: "Reply" },
  };
}

const today = new Date(2026, 9, 24, 22);

describe("reading factors from what was said", () => {
  it("finds hours of sleep in digits or words", () => {
    expect(extractFactors("Slept 8 hours, felt great.").sleepHours).toBe(8);
    expect(extractFactors("I only got like five hours.").sleepHours).toBe(5);
    expect(extractFactors("6.5 hours of sleep.").sleepHours).toBe(6.5);
    expect(extractFactors("Long day of classes.").sleepHours).toBeNull();
  });

  it("treats skipping the gym as no gym", () => {
    expect(extractFactors("Great workout this morning.").gym).toBe(true);
    expect(extractFactors("Skipped the gym again.").gym).toBe(false);
    expect(extractFactors("Bus to class, then homework.").gym).toBeNull();
  });

  it("lets a tag count even when the words don't say it", () => {
    const entry: JournalEntry = {
      ...ratedEntry(20, 7, "Normal day."),
      tags: ["gym"],
    };
    expect(factorsOf(entry).gym).toBe(true);
  });

  it("prefers the AI's reading when there is one", () => {
    const entry = ratedEntry(20, 7, "Slept 8 hours.");
    entry.reflection = {
      rating: 7,
      summary: "Summary",
      reply: "Reply",
      factors: {
        sleepHours: 6,
        gym: null,
        ateWell: null,
        social: null,
        productive: null,
        stressed: null,
      },
    };
    expect(factorsOf(entry).sleepHours).toBe(6);
  });

  it("drops a malformed AI reading instead of rejecting the response", () => {
    const reflection = parseReflection({
      rating: 7,
      summary: "S",
      reply: "R",
      factors: { sleepHours: "lots", gym: "yes" },
    });
    expect(reflection?.factors).toEqual({
      sleepHours: null,
      gym: null,
      ateWell: null,
      social: null,
      productive: null,
      stressed: null,
    });
  });
});

describe("finding patterns", () => {
  it("finds that well-slept days go better", () => {
    const entries = [
      ratedEntry(15, 8, "Slept 8 hours, good day."),
      ratedEntry(16, 9, "Got 7 hours of sleep, great day."),
      ratedEntry(17, 5, "Slept 5 hours, tired."),
      ratedEntry(18, 4, "Only got four hours, rough."),
    ];
    expect(findPatterns(entries, today)[0].text).toBe(
      "On days you slept 7+ hours, you averaged 8.5, vs 4.5 otherwise.",
    );
  });

  it("needs at least two days on each side", () => {
    const entries = [
      ratedEntry(15, 9, "Gym day."),
      ratedEntry(16, 4, "Long lecture day."),
      ratedEntry(17, 5, "Homework all day."),
    ];
    expect(findPatterns(entries, today)).toEqual([]);
  });

  it("ignores differences smaller than a point", () => {
    const entries = [
      ratedEntry(15, 7, "Gym day."),
      ratedEntry(16, 7, "Workout then class."),
      ratedEntry(17, 7, "Long lecture day."),
      ratedEntry(18, 6.5, "Homework all day."),
    ];
    expect(findPatterns(entries, today)).toEqual([]);
  });

  it("only looks at the last 60 days", () => {
    const old = [
      ratedEntry(1, 9, "Gym."),
      ratedEntry(2, 9, "Gym."),
      ratedEntry(3, 3, "Class."),
      ratedEntry(4, 3, "Class."),
    ];
    expect(findPatterns(old, new Date(2027, 0, 15))).toEqual([]);
  });
});
