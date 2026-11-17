import { describe, expect, it } from "vitest";
import {
  buildLegs,
  type CustomLeg,
  customProblem,
  customStrategy,
  nextCustomLeg,
  defaultStrikes,
  netCost,
  strategyById,
  strategyPnl,
  strikeProblem,
  summarize,
} from "./optionStrategies";

const STRIKES = [90, 95, 100, 105, 110, 115, 120];
/** Simple prices: every option costs $2, so the math is easy to check by hand. */
const flat = () => 2;

function legsFor(id: string, strikes: number[], spot = 100) {
  return buildLegs(strategyById(id), strikes, spot, flat);
}

describe("option strategies", () => {
  it("starts with strikes around today's price", () => {
    expect(defaultStrikes(strategyById("straddle"), STRIKES, 101)).toEqual([
      100,
    ]);
    expect(defaultStrikes(strategyById("iron-condor"), STRIKES, 105)).toEqual([
      90, 95, 115, 120,
    ]);
    expect(defaultStrikes(strategyById("iron-condor"), STRIKES, 100)).toEqual([
      90, 95, 110, 120,
    ]);
    // Near the edge of the chain, strikes stop at the last one.
    expect(defaultStrikes(strategyById("bull-call"), STRIKES, 119)).toEqual([
      115, 120,
    ]);
    expect(defaultStrikes(strategyById("straddle"), [], 100)).toEqual([]);
  });

  it("explains strikes in the wrong order", () => {
    const spread = strategyById("bull-call");
    expect(strikeProblem(spread, [105, 100])).toContain("must be above");
    expect(strikeProblem(spread, [100, 100])).toContain("must be above");
    expect(strikeProblem(spread, [100, 105])).toBeNull();
  });

  it("works out a straddle: loses the cost if the stock sits still", () => {
    const legs = legsFor("straddle", [100]);
    expect(netCost(legs, 1)).toBe(400);
    expect(strategyPnl(legs, 1, 100)).toBe(-400);
    expect(strategyPnl(legs, 1, 110)).toBe(600);
    expect(summarize(legs, 1)).toEqual({
      maxProfit: null,
      maxLoss: -400,
      breakevens: [96, 104],
    });
  });

  it("works out a bull call spread: capped gain and capped loss", () => {
    const legs = buildLegs(
      strategyById("bull-call"),
      [100, 110],
      100,
      (_k, side) => (side === "buy" ? 3 : 1),
    );
    expect(netCost(legs, 2)).toBe(400);
    expect(summarize(legs, 2)).toEqual({
      maxProfit: 1600,
      maxLoss: -400,
      breakevens: [102],
    });
  });

  it("works out a covered call: loss only if the stock collapses", () => {
    const legs = legsFor("covered-call", [110]);
    expect(netCost(legs, 1)).toBe(100 * 100 - 200);
    expect(summarize(legs, 1)).toEqual({
      maxProfit: 1200,
      maxLoss: -9800,
      breakevens: [98],
    });
  });

  it("works out an iron condor: collects a credit, wins between the middle strikes", () => {
    const legs = buildLegs(
      strategyById("iron-condor"),
      [90, 95, 105, 110],
      100,
      (_k, side) => (side === "sell" ? 2 : 1),
    );
    expect(netCost(legs, 1)).toBe(-200);
    expect(strategyPnl(legs, 1, 100)).toBe(200);
    expect(summarize(legs, 1)).toEqual({
      maxProfit: 200,
      maxLoss: -300,
      breakevens: [93, 107],
    });
  });

  it("works out a bear put spread", () => {
    const legs = legsFor("bear-put", [95, 105]);
    // Both legs cost $2, so it's free, wins below 105, and never loses.
    expect(netCost(legs, 1)).toBe(0);
    expect(summarize(legs, 1).maxProfit).toBe(1000);
    expect(summarize(legs, 1).maxLoss).toBe(0);
  });
});

describe("custom strategies", () => {
  it("prices custom legs exactly like the matching ready-made strategy", () => {
    const custom = buildLegs(
      customStrategy([
        { side: "buy", kind: "call", strike: 100 },
        { side: "sell", kind: "call", strike: 110 },
      ]),
      [100, 110],
      100,
      flat,
    );
    const ready = legsFor("bull-call", [100, 110]);
    expect(custom).toEqual(ready);
    expect(summarize(custom, 2)).toEqual(summarize(ready, 2));
    expect(netCost(custom, 2)).toBe(netCost(ready, 2));
  });

  it("allows strikes in any order, since legs are the trader's own", () => {
    expect(
      customProblem([
        { side: "sell", kind: "put", strike: 95 },
        { side: "buy", kind: "put", strike: 90 },
      ]),
    ).toBeNull();
  });

  it("explains empty, too many, or repeated legs", () => {
    expect(customProblem([])).toBe("Add at least one leg.");
    const leg = (strike: number): CustomLeg => ({
      side: "buy",
      kind: "call",
      strike,
    });
    expect(customProblem([90, 95, 100, 105, 110].map(leg))).toBe(
      "Use 4 legs or fewer.",
    );
    expect(customProblem([leg(100), { ...leg(100), side: "sell" }])).toBe(
      "Two legs use the 100 call. Pick another strike or remove one.",
    );
  });

  it("suggests the other side one strike out for the next leg", () => {
    expect(
      nextCustomLeg([{ side: "buy", kind: "call", strike: 100 }], STRIKES),
    ).toEqual({ side: "sell", kind: "call", strike: 105 });
    expect(
      nextCustomLeg([{ side: "sell", kind: "put", strike: 100 }], STRIKES),
    ).toEqual({ side: "buy", kind: "put", strike: 95 });
    // At the top of the chain it steps the other way.
    expect(
      nextCustomLeg([{ side: "buy", kind: "call", strike: 120 }], STRIKES),
    ).toEqual({ side: "sell", kind: "call", strike: 115 });
  });
});
