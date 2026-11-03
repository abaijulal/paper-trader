import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasSeenTour, markTourSeen, TOUR_STEPS } from "./tour";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** True if index.html has an element matching a simple `#id` or `.class` selector. */
function pageHas(selector: string): boolean {
  const name = selector.slice(1);
  return selector.startsWith("#")
    ? html.includes(`id="${name}"`)
    : new RegExp(`class="[^"]*\\b${name}\\b`).test(html);
}

describe("first-visit tour", () => {
  it("points every step at something on the page", () => {
    for (const step of TOUR_STEPS) {
      expect(pageHas(step.target), step.target).toBe(true);
    }
  });

  it("answers the questions from the 10/27 feedback", () => {
    const all = TOUR_STEPS.map((step) => step.text).join(" ");
    expect(all).toContain("SPY"); // which ticker to start with
    expect(all).toContain("Realized P&L"); // what the Home numbers mean
    expect(all).toContain("recorded the moment it fills"); // when a trade counts
  });

  it("shows once, then stays away", () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
    };
    expect(hasSeenTour(storage)).toBe(false);
    markTourSeen(storage);
    expect(hasSeenTour(storage)).toBe(true);
  });
});
