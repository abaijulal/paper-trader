import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  chapterPage,
  clampPage,
  GUIDE_CHAPTERS,
  PAGE_COUNT,
} from "./guideBook";

describe("Guide booklet", () => {
  it("has a chapter for every page in the sidebar", () => {
    const html = readFileSync(
      new URL("../index.html", import.meta.url),
      "utf8",
    );
    const pages = [...html.matchAll(/data-page="([a-z]+)"/g)].map((m) => m[1]);
    const covered = new Set(GUIDE_CHAPTERS.map((chapter) => chapter.page));
    for (const page of pages.filter((name) => name !== "guide")) {
      expect(covered.has(page), page).toBe(true);
    }
  });

  it("covers the newest features", () => {
    const names = GUIDE_CHAPTERS.flatMap((chapter) =>
      chapter.features.map((feature) => feature.name),
    );
    expect(names).toContain("Trailing stops");
    expect(names).toContain("Weekly review card");
  });

  it("numbers pages as cover, contents, then chapters", () => {
    expect(PAGE_COUNT).toBe(GUIDE_CHAPTERS.length + 2);
    expect(chapterPage(0)).toBe(2);
    expect(clampPage(99)).toBe(PAGE_COUNT - 1);
    expect(clampPage(-3)).toBe(0);
    expect(clampPage(Number("junk"))).toBe(0);
  });
});
