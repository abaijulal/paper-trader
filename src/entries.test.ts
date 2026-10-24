import { describe, expect, it } from "vitest";
import {
  addEntry,
  createBackup,
  importEntries,
  loadEntries,
  parseBackup,
  saveReflection,
} from "./entries";

/** A stand-in for the browser's localStorage so tests run outside a browser. */
function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("journal entries", () => {
  it("starts with no entries", () => {
    expect(loadEntries(createMemoryStorage())).toEqual([]);
  });

  it("keeps saved entries, newest first, after reloading", () => {
    const storage = createMemoryStorage();
    addEntry(
      storage,
      "Gym in the morning, slept 7 hours.",
      new Date("2026-10-05T22:00:00Z"),
    );
    addEntry(
      storage,
      "  Long day of homework.  ",
      new Date("2026-10-06T22:00:00Z"),
    );

    const entries = loadEntries(storage);
    expect(entries.map((entry) => entry.text)).toEqual([
      "Long day of homework.",
      "Gym in the morning, slept 7 hours.",
    ]);
  });

  it("rejects an empty entry", () => {
    const storage = createMemoryStorage();
    expect(() => addEntry(storage, "   ")).toThrow();
    expect(loadEntries(storage)).toEqual([]);
  });

  it("treats corrupted saved data as no entries instead of crashing", () => {
    const storage = createMemoryStorage({
      "voice-journal.entries": "{not json",
    });
    expect(loadEntries(storage)).toEqual([]);
  });

  it("keeps the AI response with its entry after reloading", () => {
    const storage = createMemoryStorage();
    const entry = addEntry(storage, "Gym, then homework all night.");
    saveReflection(storage, entry.id, {
      rating: 7,
      summary: "You worked out and studied.",
      reply: "Solid day.",
    });

    const [reloaded] = loadEntries(storage);
    expect(reloaded.text).toBe("Gym, then homework all night.");
    expect(reloaded.reflection?.rating).toBe(7);
  });
});

describe("backup", () => {
  it("restores every entry into an empty app", () => {
    const original = createMemoryStorage();
    addEntry(original, "Gym day.", new Date("2026-10-12T22:00:00Z"), ["gym"]);
    const second = addEntry(original, "Homework day.");
    saveReflection(original, second.id, {
      rating: 6,
      summary: "You studied.",
      reply: "Nice.",
    });
    const backupFile = createBackup(loadEntries(original));

    const restored = createMemoryStorage();
    expect(importEntries(restored, parseBackup(backupFile))).toEqual({
      added: 2,
      alreadyHere: 0,
    });
    expect(loadEntries(restored)).toEqual(loadEntries(original));
  });

  it("doesn't duplicate entries when the same backup is imported twice", () => {
    const storage = createMemoryStorage();
    addEntry(storage, "Only entry.");
    const backupFile = createBackup(loadEntries(storage));
    expect(importEntries(storage, parseBackup(backupFile))).toEqual({
      added: 0,
      alreadyHere: 1,
    });
    expect(loadEntries(storage)).toHaveLength(1);
  });

  it("rejects a file that isn't a backup", () => {
    expect(() => parseBackup("not json")).toThrow(
      "That file isn't a journal backup.",
    );
    expect(() => parseBackup(JSON.stringify({ entries: [] }))).toThrow(
      "That file isn't a journal backup.",
    );
  });
});
