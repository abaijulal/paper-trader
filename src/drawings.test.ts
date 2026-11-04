import { describe, expect, it } from "vitest";
import {
  addLevel,
  addTrend,
  emptyDrawings,
  lineCount,
  loadAllDrawings,
  undoLast,
  visibleDrawings,
} from "./drawings";

const trend = (timeframe: string) => ({
  timeframe,
  from: { time: 100, price: 10 },
  to: { time: 200, price: 12 },
});

describe("chart drawings", () => {
  it("shows flat lines on every candle size and trend lines only on their own", () => {
    const saved = addLevel(addTrend(emptyDrawings(), trend("5m")), 11);
    expect(visibleDrawings(saved, "5m")).toHaveLength(2);
    expect(visibleDrawings(saved, "1D")).toEqual([
      { kind: "level", price: 11 },
    ]);
  });

  it("undoes the newest line of either kind", () => {
    let saved = addTrend(emptyDrawings(), trend("1m"));
    saved = addLevel(saved, 11);
    saved = undoLast(saved);
    expect(saved.levels).toEqual([]);
    expect(saved.trends).toHaveLength(1);
    saved = undoLast(undoLast(saved));
    expect(lineCount(saved)).toBe(0);
  });

  it("ignores broken saved drawings", () => {
    expect(loadAllDrawings({ getItem: () => "{bad" })).toEqual({});
    expect(
      loadAllDrawings({
        getItem: () => '{"SPY":{"trends":[],"levels":[5]},"X":3}',
      }),
    ).toEqual({ SPY: { trends: [], levels: [5], order: [] } });
  });
});
