import type { KeyValueStorage } from "./portfolio";

const STORAGE_KEY = "paper-avwap-v1";
export const MAX_ANCHORS = 3;

/** Anchor times (candle seconds) by stock, oldest anchor first. */
export type AnchorsBySymbol = Record<string, number[]>;

export function loadAnchors(storage: KeyValueStorage): AnchorsBySymbol {
  try {
    const saved: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    const result: AnchorsBySymbol = {};
    for (const [symbol, times] of Object.entries(saved)) {
      if (!Array.isArray(times)) continue;
      const valid = times.filter((time) => Number.isFinite(time));
      if (valid.length) result[symbol] = valid.slice(-MAX_ANCHORS);
    }
    return result;
  } catch {
    return {};
  }
}

export function saveAnchors(
  storage: KeyValueStorage,
  anchors: AnchorsBySymbol,
): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(anchors));
  } catch {
    // Kept until the page closes.
  }
}

/**
 * Adds an anchor for a stock. A fourth replaces the oldest, and the same
 * candle twice is kept once.
 */
export function addAnchor(
  anchors: AnchorsBySymbol,
  symbol: string,
  time: number,
): AnchorsBySymbol {
  const list = (anchors[symbol] ?? []).filter((item) => item !== time);
  return { ...anchors, [symbol]: [...list, time].slice(-MAX_ANCHORS) };
}

export function clearAnchors(
  anchors: AnchorsBySymbol,
  symbol: string,
): AnchorsBySymbol {
  const { [symbol]: _removed, ...rest } = anchors;
  return rest;
}
