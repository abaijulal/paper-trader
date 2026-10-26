import { describe, expect, it } from "vitest";
import {
  breadthPart,
  gaugeLabel,
  gaugeScore,
  momentumPart,
  safeHavenPart,
  volatilityPart,
} from "./sentiment";

const flat = (value: number, length: number) =>
  Array.from({ length }, () => value);

describe("fear & greed gauge", () => {
  it("reads a VIX spike as fear and a calm VIX as greed", () => {
    expect(volatilityPart([...flat(15, 59), 21])?.score).toBe(0);
    expect(volatilityPart([...flat(20, 59), 18])?.score).toBeGreaterThan(60);
  });

  it("reads a market above its 125-day average as greed", () => {
    expect(momentumPart([...flat(100, 129), 104])?.score).toBeGreaterThan(80);
    expect(momentumPart(flat(100, 50))).toBeNull();
  });

  it("counts sectors above their 50-day average", () => {
    const rising = [...flat(100, 59), 110];
    const falling = [...flat(100, 59), 90];
    const part = breadthPart([rising, rising, falling, falling]);
    expect(part?.score).toBe(50);
    expect(part?.reading).toBe("2 of 4 sectors above their 50-day average");
  });

  it("reads bonds beating stocks as fear", () => {
    const stocks = [...flat(100, 21), 97];
    const bonds = [...flat(100, 21), 102];
    expect(safeHavenPart(stocks, bonds)?.score).toBe(0);
  });

  it("averages the parts and names the mood", () => {
    expect(gaugeScore([])).toBeNull();
    expect(gaugeLabel(10)).toBe("Extreme fear");
    expect(gaugeLabel(50)).toBe("Neutral");
    expect(gaugeLabel(80)).toBe("Extreme greed");
  });
});
