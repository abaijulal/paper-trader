import { describe, expect, it } from "vitest";
import {
  betaText,
  bigMoney,
  peText,
  rangePosition,
  rangeText,
} from "./stockInfo";

describe("About tab helpers", () => {
  it("shortens big dollar amounts", () => {
    expect(bigMoney(5_117_071_851_520)).toBe("$5.12T");
    expect(bigMoney(9_453_209_600)).toBe("$9.45B");
    expect(bigMoney(350_400_000)).toBe("$350.4M");
    expect(bigMoney(52_000)).toBe("$52,000");
  });

  it("places the price inside its 52-week range", () => {
    expect(rangePosition(300, 200, 400)).toBe(0.5);
    expect(rangePosition(450, 200, 400)).toBe(1);
    expect(rangePosition(100, 200, 400)).toBe(0);
    expect(rangePosition(10, 10, 10)).toBe(0.5);
  });

  it("says how far it is from the nearer end of the range", () => {
    expect(rangeText(352.78, 243.42, 360.83)).toBe(
      "2% below its 52-week high.",
    );
    expect(rangeText(250, 243.42, 360.83)).toBe("3% above its 52-week low.");
    expect(rangeText(361, 243.42, 360.83)).toBe("At a new 52-week high.");
  });

  it("explains P/E and beta in plain words", () => {
    expect(peText(null)).toBe("No P/E: it isn't profitable, or it's a fund.");
    expect(peText(12)).toMatch(/^Cheap/);
    expect(peText(22)).toMatch(/^About average/);
    expect(peText(39.2)).toMatch(/^Pricey/);
    expect(betaText(1.09)).toBe("Moves about like the market.");
    expect(betaText(2.3)).toBe("Swings about 2.3× as much as the market.");
    expect(betaText(null)).toBe("");
  });
});
