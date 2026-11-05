import type { Candle } from "./marketApi";

/** How many other stocks can be drawn over the chart at once. */
export const MAX_COMPARE = 3;
/** One color per compare slot, distinct from the candles and indicators. */
export const COMPARE_COLORS = ["#f0b90b", "#ce93d8", "#4fc3f7"];
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;
const COMPARE_KEY = "paper-compare-v1";

/**
 * Adds a ticker to the compare list, or says why it can't. `main` is the
 * stock already on the chart.
 */
export function addComparison(
  list: string[],
  raw: string,
  main: string,
): string[] | string {
  const symbol = raw.trim().toUpperCase();
  if (!TICKER.test(symbol)) return "Type a ticker symbol, like AMD.";
  if (symbol === main) return `${symbol} is already the main chart.`;
  if (list.includes(symbol)) return `${symbol} is already being compared.`;
  if (list.length >= MAX_COMPARE) {
    return `You can compare up to ${MAX_COMPARE} stocks. Remove one first.`;
  }
  return [...list, symbol];
}

/** The % move from the first candle to the last, or null with too little data. */
export function percentMove(candles: Candle[]): number | null {
  const first = candles[0]?.close;
  const last = candles[candles.length - 1]?.close;
  return first && last ? last / first - 1 : null;
}

export function loadComparisons(storage: Pick<Storage, "getItem">): string[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(COMPARE_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved
          .filter((item): item is string => typeof item === "string")
          .slice(0, MAX_COMPARE)
      : [];
  } catch {
    return [];
  }
}

export function saveComparisons(
  storage: Pick<Storage, "setItem">,
  list: string[],
): void {
  try {
    storage.setItem(COMPARE_KEY, JSON.stringify(list));
  } catch {
    // Without storage the list lasts until the page closes.
  }
}
