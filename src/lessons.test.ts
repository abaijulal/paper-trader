import { describe, expect, it } from "vitest";
import { LESSONS, loadProgress, nextLesson, saveProgress } from "./lessons";

function memoryStorage() {
  const saved = new Map<string, string>();
  return {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
}

describe("beginner lessons", () => {
  it("covers what Nitin got stuck on, in beginner order", () => {
    const ids = LESSONS.map((lesson) => lesson.id);
    expect(ids.indexOf("first-trade")).toBeLessThan(
      ids.indexOf("limit-orders"),
    );
    expect(ids.indexOf("limit-orders")).toBeLessThan(
      ids.indexOf("stops-and-targets"),
    );
  });

  it("starts at lesson 1 and moves on as lessons are done", () => {
    const done = new Set<string>();
    expect(nextLesson(done)).toBe(LESSONS[0]);
    done.add(LESSONS[0].id);
    expect(nextLesson(done)).toBe(LESSONS[1]);
    LESSONS.forEach((lesson) => done.add(lesson.id));
    expect(nextLesson(done)).toBeUndefined();
  });

  it("remembers finished lessons after a reload", () => {
    const storage = memoryStorage();
    saveProgress(storage, new Set([LESSONS[0].id, LESSONS[1].id]));
    expect(loadProgress(storage)).toEqual(
      new Set([LESSONS[0].id, LESSONS[1].id]),
    );
  });

  it("ignores broken or unknown saved progress", () => {
    const storage = memoryStorage();
    storage.setItem("paper-lessons-done-v1", "not json");
    expect(loadProgress(storage).size).toBe(0);
    storage.setItem(
      "paper-lessons-done-v1",
      JSON.stringify(["gone", LESSONS[2].id]),
    );
    expect(loadProgress(storage)).toEqual(new Set([LESSONS[2].id]));
  });
});
