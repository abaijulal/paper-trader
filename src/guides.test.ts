import { describe, expect, it } from "vitest";
import { INDICATORS } from "./chartIndicators";
import { INDICATOR_GUIDES, type OrderTerm, orderGuide } from "./guides";

describe("beginner guides", () => {
  it("explain every indicator in the Indicators menu", () => {
    for (const indicator of INDICATORS) {
      const guide = INDICATOR_GUIDES[indicator.id];
      expect(guide, indicator.id).toBeDefined();
      expect(guide.points.map((point) => point.heading)).toEqual([
        "What it is",
        "How to read it",
        "How traders use it",
        "Watch out",
      ]);
      for (const point of guide.points)
        expect(point.text.length).toBeGreaterThan(20);
    }
  });

  it("give order examples with the stock on screen and sensible prices", () => {
    const stop = orderGuide("stopLoss", "TSLA", 200);
    const example = stop.points.find((point) => point.heading === "Example")!;
    expect(example.text).toContain("TSLA");
    expect(example.text).toContain("$200.00");
    expect(example.text).toContain("$190.00"); // stop below the price
    expect(orderGuide("takeProfit", "TSLA", 200).points[1].text).toContain(
      "$220.00", // target above the price
    );
  });

  it("explain each order choice", () => {
    const terms: OrderTerm[] = ["orderType", "stopLoss", "takeProfit"];
    for (const term of terms) {
      expect(
        orderGuide(term, "AAPL", 150).points.length,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});
