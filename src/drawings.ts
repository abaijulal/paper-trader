import type { ChartDrawing } from "./chartView";

/** A saved trend line: kept per candle size, since its two points are candle times. */
export interface SavedTrend {
  timeframe: string;
  from: { time: number; price: number };
  to: { time: number; price: number };
}

/** Everything drawn on one stock. Flat lines show on every candle size. */
export interface StockDrawings {
  trends: SavedTrend[];
  levels: number[];
  /** Kinds in the order they were drawn, newest last, for Undo. */
  order: Array<"trend" | "level">;
}

export const emptyDrawings = (): StockDrawings => ({
  trends: [],
  levels: [],
  order: [],
});

/** The lines to draw for one candle size. */
export function visibleDrawings(
  saved: StockDrawings,
  timeframe: string,
): ChartDrawing[] {
  return [
    ...saved.levels.map((price) => ({ kind: "level" as const, price })),
    ...saved.trends
      .filter((trend) => trend.timeframe === timeframe)
      .map((trend) => ({
        kind: "trend" as const,
        from: trend.from,
        to: trend.to,
      })),
  ];
}

export function addTrend(
  saved: StockDrawings,
  trend: SavedTrend,
): StockDrawings {
  return {
    ...saved,
    trends: [...saved.trends, trend],
    order: [...saved.order, "trend"],
  };
}

export function addLevel(saved: StockDrawings, price: number): StockDrawings {
  return {
    ...saved,
    levels: [...saved.levels, price],
    order: [...saved.order, "level"],
  };
}

/** Removes the newest line of either kind. */
export function undoLast(saved: StockDrawings): StockDrawings {
  const kind = saved.order[saved.order.length - 1];
  if (!kind) return saved;
  return {
    trends: kind === "trend" ? saved.trends.slice(0, -1) : saved.trends,
    levels: kind === "level" ? saved.levels.slice(0, -1) : saved.levels,
    order: saved.order.slice(0, -1),
  };
}

export const lineCount = (saved: StockDrawings) =>
  saved.trends.length + saved.levels.length;

const DRAWINGS_KEY = "paper-drawings-v1";

export function loadAllDrawings(
  storage: Pick<Storage, "getItem">,
): Record<string, StockDrawings> {
  try {
    const saved: unknown = JSON.parse(storage.getItem(DRAWINGS_KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return {};
    const result: Record<string, StockDrawings> = {};
    for (const [symbol, value] of Object.entries(saved)) {
      const item = value as Partial<StockDrawings>;
      if (Array.isArray(item.trends) && Array.isArray(item.levels)) {
        result[symbol] = {
          trends: item.trends,
          levels: item.levels,
          order: Array.isArray(item.order) ? item.order : [],
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveAllDrawings(
  storage: Pick<Storage, "setItem">,
  all: Record<string, StockDrawings>,
): void {
  try {
    storage.setItem(DRAWINGS_KEY, JSON.stringify(all));
  } catch {
    // Without storage, lines last until the page closes.
  }
}
