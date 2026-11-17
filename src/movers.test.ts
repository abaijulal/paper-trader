import { describe, expect, it } from "vitest";
import type { Mover } from "./marketApi";
import { moverNote, relativeVolume, shortCount } from "./movers";

const mover = (extra: Partial<Mover> = {}): Mover => ({
  symbol: "SMMT",
  name: "Summit Therapeutics Inc.",
  price: 11.82,
  change: -2.33,
  changePercent: -16.47,
  volume: 24_430_590,
  averageVolume: 6_175_434,
  marketCap: 9_453_209_600,
  ...extra,
});

describe("movers list", () => {
  it("shortens big counts", () => {
    expect(shortCount(24_430_590)).toBe("24.4M");
    expect(shortCount(9_453_209_600)).toBe("9.5B");
    expect(shortCount(950_400)).toBe("950K");
    expect(shortCount(820)).toBe("820");
  });

  it("compares today's volume with a usual day", () => {
    expect(relativeVolume(mover())).toBeCloseTo(3.96, 2);
    expect(relativeVolume(mover({ averageVolume: null }))).toBeNull();
    expect(relativeVolume(mover({ averageVolume: 0 }))).toBeNull();
  });

  it("points out heavy volume and very cheap stocks", () => {
    expect(moverNote(mover())).toBe("4.0× its usual volume");
    expect(moverNote(mover({ price: 3.1, averageVolume: null }))).toBe(
      "under $5: moves fast, wide spreads",
    );
    expect(moverNote(mover({ volume: 7_000_000 }))).toBe("");
  });
});
