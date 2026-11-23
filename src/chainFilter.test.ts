import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHAIN_FILTER,
  loadChainFilter,
  rowVisible,
  saveChainFilter,
} from "./chainFilter";

const row = (
  strike: number,
  callDelta: number | null = null,
  putDelta: number | null = null,
) => ({ strike, callDelta, putDelta });

describe("option chain filters", () => {
  it("shows every row by default", () => {
    expect(rowVisible(row(10), 100, DEFAULT_CHAIN_FILTER)).toBe(true);
  });

  it("keeps strikes within a share of the price, both ends included", () => {
    const filter = { within: 0.1, activeDelta: false };
    expect(rowVisible(row(90), 100, filter)).toBe(true);
    expect(rowVisible(row(110), 100, filter)).toBe(true);
    expect(rowVisible(row(89), 100, filter)).toBe(false);
    expect(rowVisible(row(111), 100, filter)).toBe(false);
  });

  it("keeps deltas from 0.15 to 0.85, reading the put when the call has none", () => {
    const filter = { within: null, activeDelta: true };
    expect(rowVisible(row(100, 0.5), 100, filter)).toBe(true);
    expect(rowVisible(row(130, 0.05), 100, filter)).toBe(false);
    expect(rowVisible(row(70, 0.95), 100, filter)).toBe(false);
    expect(rowVisible(row(105, null, -0.4), 100, filter)).toBe(true);
    expect(rowVisible(row(60, null, -0.02), 100, filter)).toBe(false);
  });

  it("never hides a row just because its delta is unknown", () => {
    expect(rowVisible(row(100), 100, { within: null, activeDelta: true })).toBe(
      true,
    );
  });

  it("remembers the choice, and survives a damaged save", () => {
    const items = new Map<string, string>();
    const storage = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    };
    saveChainFilter(storage, { within: 0.05, activeDelta: true });
    expect(loadChainFilter(storage)).toEqual({
      within: 0.05,
      activeDelta: true,
    });
    items.set("paper-chain-filter-v1", "{oops");
    expect(loadChainFilter(storage)).toEqual(DEFAULT_CHAIN_FILTER);
  });
});
