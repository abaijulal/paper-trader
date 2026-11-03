import { describe, expect, it } from "vitest";
import {
  addProblem,
  DEFAULT_WATCHLIST,
  loadWatchlist,
  MAX_WATCHLIST,
} from "./watchlist";

const storageWith = (value: string | null) => ({ getItem: () => value });

describe("watchlist", () => {
  it("starts with popular stocks when nothing is saved", () => {
    expect(loadWatchlist(storageWith(null))).toEqual(DEFAULT_WATCHLIST);
  });

  it("keeps the list the Ideas page saved", () => {
    expect(loadWatchlist(storageWith('["NFLX","SPY"]'))).toEqual([
      "NFLX",
      "SPY",
    ]);
  });

  it("falls back to the defaults if the saved list is broken", () => {
    expect(loadWatchlist(storageWith("{oops"))).toEqual(DEFAULT_WATCHLIST);
  });

  it("explains why a ticker can't be added", () => {
    expect(addProblem([], "NFLX")).toBeNull();
    expect(addProblem([], "NOT A TICKER")).toBe(
      "Type a ticker symbol, like NFLX.",
    );
    expect(addProblem(["SPY"], "SPY")).toBe(
      "SPY is already on your watchlist.",
    );
    const full = Array.from({ length: MAX_WATCHLIST }, (_, i) => `T${i}`);
    expect(addProblem(full, "NFLX")).toContain("up to 25");
  });
});
