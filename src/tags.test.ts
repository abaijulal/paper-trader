import { describe, expect, it } from "vitest";
import { addCustomTag, loadCustomTags, removeCustomTag } from "./tags";
import { createMemoryStorage } from "./testStorage";

describe("custom tags", () => {
  it("adds a tag that survives reloading", () => {
    const storage = createMemoryStorage();
    addCustomTag(storage, "☕", " Cafe ");
    expect(loadCustomTags(storage)).toMatchObject([
      { emoji: "☕", label: "Cafe" },
    ]);
  });

  it("rejects a blank or duplicate name", () => {
    const storage = createMemoryStorage();
    expect(() => addCustomTag(storage, "🏷️", "  ")).toThrow(
      "Give the tag a name.",
    );
    expect(() => addCustomTag(storage, "💪", "gym")).toThrow(
      'You already have a "gym" tag.',
    );
  });

  it("removes a tag", () => {
    const storage = createMemoryStorage();
    const tag = addCustomTag(storage, "🎵", "Music");
    removeCustomTag(storage, tag.id);
    expect(loadCustomTags(storage)).toEqual([]);
  });
});
