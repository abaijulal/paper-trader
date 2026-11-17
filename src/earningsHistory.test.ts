import { describe, expect, it } from "vitest";
import {
  comparedWithUsual,
  historySentence,
  usualText,
} from "./earningsHistory";
import type { EarningsMoves } from "./marketApi";

const move = (change: number) => ({
  reportedAt: 0,
  reactionDate: "2026-08-27",
  before: 100,
  after: 100 * (1 + change),
  change,
});

/** NVIDIA's last four reports, as Yahoo showed them on Nov 17, 2026. */
const nvda: EarningsMoves = {
  symbol: "NVDA",
  // The live values; −3.15% exactly would round down to 3.1 in floating point.
  moves: [move(0.0874), move(-0.0177), move(-0.0546), move(-0.03152)],
  averageAbs: 0.0478,
};

describe("past earnings moves, in words", () => {
  it("compares the expected move with the usual one", () => {
    expect(comparedWithUsual(0.083, 0.048)).toBe("more");
    expect(comparedWithUsual(0.03, 0.048)).toBe("less");
    expect(comparedWithUsual(0.05, 0.048)).toBe("about");
  });

  it("lists each move and the average", () => {
    expect(historySentence(nvda)).toBe(
      "After its last 4 reports it moved +8.7%, −1.8%, −5.5%, −3.2% (±4.8% on average).",
    );
    expect(usualText(nvda)).toBe("±4.8% usual");
  });

  it("adds how this time compares", () => {
    expect(historySentence(nvda, 0.083)).toBe(
      "After its last 4 reports it moved +8.7%, −1.8%, −5.5%, −3.2% (±4.8% on average). Options expect more than usual this time (±8.3%).",
    );
  });

  it("says nothing without any past moves", () => {
    const none: EarningsMoves = { symbol: "SPY", moves: [], averageAbs: null };
    expect(historySentence(none, 0.02)).toBe("");
    expect(usualText(none)).toBe("");
  });
});
