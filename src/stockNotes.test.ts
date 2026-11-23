import { describe, expect, it } from "vitest";
import { cleanNote, loadNotes, MAX_NOTE_LENGTH, withNote } from "./stockNotes";

const storageWith = (value: string | null) => ({
  getItem: () => value,
  setItem: () => {},
});

describe("stock notes", () => {
  it("keeps a note to one trimmed line of at most 140 characters", () => {
    expect(cleanNote("  Waiting for\n a close over $350  ")).toBe(
      "Waiting for a close over $350",
    );
    expect(cleanNote("x".repeat(200))).toHaveLength(MAX_NOTE_LENGTH);
    expect(cleanNote("   ")).toBe("");
  });

  it("adds, replaces, and removes a stock's note", () => {
    let notes = withNote({}, "AAPL", "Buy the retest of $350");
    notes = withNote(notes, "NVDA", "Earnings Wednesday");
    notes = withNote(notes, "AAPL", "Changed my mind");
    expect(notes).toEqual({
      AAPL: "Changed my mind",
      NVDA: "Earnings Wednesday",
    });
    expect(withNote(notes, "AAPL", "  ")).toEqual({
      NVDA: "Earnings Wednesday",
    });
  });

  it("loads saved notes and ignores damaged ones", () => {
    expect(
      loadNotes(storageWith('{"AAPL":"Retest","TSLA":5,"MSFT":"  "}')),
    ).toEqual({ AAPL: "Retest" });
    expect(loadNotes(storageWith("not json"))).toEqual({});
    expect(loadNotes(storageWith("[1,2]"))).toEqual({});
    expect(loadNotes(storageWith(null))).toEqual({});
  });
});
