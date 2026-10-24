import { describe, expect, it } from "vitest";
import {
  clearAskHistory,
  loadAskHistory,
  saveToAskHistory,
} from "./askHistory";
import { createMemoryStorage } from "./testStorage";

describe("ask history", () => {
  it("keeps past questions, newest first, and can clear them", () => {
    const storage = createMemoryStorage();
    const asked = (question: string) => ({
      question,
      answer: "An answer.",
      isSample: true,
      askedAt: new Date().toISOString(),
    });
    saveToAskHistory(storage, asked("First?"));
    saveToAskHistory(storage, asked("Second?"));
    expect(loadAskHistory(storage).map((item) => item.question)).toEqual([
      "Second?",
      "First?",
    ]);
    clearAskHistory(storage);
    expect(loadAskHistory(storage)).toEqual([]);
  });
});
