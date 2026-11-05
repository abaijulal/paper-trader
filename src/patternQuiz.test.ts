import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import {
  choicesFor,
  CONTEXT,
  HARD_PATTERNS,
  hardTail,
  LOOKALIKES,
  patternMeaning,
  pickQuestion,
  QUIZ_PATTERNS,
} from "./patternQuiz";
import { findPatterns } from "./patterns";

/** A choppy series with patterns scattered through it, from a fixed seed. */
function choppyCandles(count: number): Candle[] {
  let seed = 42;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let price = 100;
  return Array.from({ length: count }, (_, i) => {
    const open = price;
    const close = open * (1 + (random() - 0.5) * 0.06);
    const high = Math.max(open, close) * (1 + random() * 0.03);
    const low = Math.min(open, close) * (1 - random() * 0.03);
    price = close;
    return { time: i * 86_400, open, high, low, close, volume: 1 };
  });
}

describe("spot the pattern quiz", () => {
  const candles = choppyCandles(400);

  it("asks about a pattern the chart's own detector found, with room around it", () => {
    for (let i = 0; i < 20; i++) {
      const question = pickQuestion(candles);
      expect(question).not.toBeNull();
      expect(question!.index).toBeGreaterThanOrEqual(CONTEXT);
      expect(findPatterns(candles)).toContainEqual(question);
    }
  });

  it("returns nothing when the chart has no patterns", () => {
    const flat = Array.from({ length: 60 }, (_, i) => ({
      time: i,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 1,
    }));
    expect(pickQuestion(flat)).toBeNull();
  });

  it("offers four different choices including the answer", () => {
    for (const answer of QUIZ_PATTERNS) {
      const choices = choicesFor(answer);
      expect(choices).toHaveLength(4);
      expect(new Set(choices).size).toBe(4);
      expect(choices).toContain(answer);
    }
  });

  it("explains every pattern with the cheat sheet's words", () => {
    for (const name of QUIZ_PATTERNS) {
      expect(patternMeaning(name), name).not.toBe("");
    }
  });

  it("hard mode offers six choices, always including the look-alike", () => {
    for (const answer of HARD_PATTERNS) {
      const choices = choicesFor(answer, Math.random, "hard");
      expect(choices, answer).toHaveLength(6);
      expect(new Set(choices).size).toBe(6);
      expect(choices).toContain(answer);
      if (LOOKALIKES[answer]) expect(choices).toContain(LOOKALIKES[answer]);
    }
    expect(choicesFor("Hammer", Math.random, "hard")).toContain("Hanging man");
  });

  it("hard mode can ask about any of the 17 patterns, normal only the basic 5", () => {
    expect(HARD_PATTERNS).toHaveLength(17);
    for (const name of QUIZ_PATTERNS) expect(HARD_PATTERNS).toContain(name);
    for (const name of Object.keys(LOOKALIKES)) {
      expect(HARD_PATTERNS, name).toContain(name);
      expect(HARD_PATTERNS, name).toContain(LOOKALIKES[name]);
    }
    const hardQuestion = pickQuestion(candles, Math.random, HARD_PATTERNS);
    expect(HARD_PATTERNS).toContain(hardQuestion?.name);
  });

  it("shows 0 to 5 candles after the pattern in hard mode", () => {
    expect(hardTail(() => 0)).toBe(0);
    expect(hardTail(() => 0.999)).toBe(5);
  });

  it("explains every hard pattern with the cheat sheet's words", () => {
    for (const name of HARD_PATTERNS) {
      expect(patternMeaning(name), name).not.toBe("");
    }
  });
});
