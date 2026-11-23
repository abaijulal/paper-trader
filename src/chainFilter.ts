/** Which rows of the option chain to show. */
export interface ChainFilter {
  /** Show strikes within this fraction of the stock price (0.1 = ±10%), or every strike with null. */
  within: number | null;
  /** Show only rows whose delta is between 0.15 and 0.85: the contracts that move with the stock. */
  activeDelta: boolean;
}

export const DEFAULT_CHAIN_FILTER: ChainFilter = {
  within: null,
  activeDelta: false,
};

export const ACTIVE_DELTA = { low: 0.15, high: 0.85 } as const;

export interface ChainRow {
  strike: number;
  /** The call's delta (0 to 1), when known. */
  callDelta: number | null;
  /** The put's delta (−1 to 0), when known. */
  putDelta: number | null;
}

/**
 * Whether a strike's row shows. The delta test reads the call's delta, or the
 * put's (as a positive number) when the call has none; a row with no delta at
 * all is kept, so a filter never hides a contract just for missing data.
 */
export function rowVisible(
  row: ChainRow,
  spot: number,
  filter: ChainFilter,
): boolean {
  if (
    filter.within !== null &&
    Math.abs(row.strike - spot) > spot * filter.within
  ) {
    return false;
  }
  if (filter.activeDelta) {
    const delta =
      row.callDelta ?? (row.putDelta === null ? null : -row.putDelta);
    if (
      delta !== null &&
      (delta < ACTIVE_DELTA.low || delta > ACTIVE_DELTA.high)
    ) {
      return false;
    }
  }
  return true;
}

const STORAGE_KEY = "paper-chain-filter-v1";

export function loadChainFilter(
  storage: Pick<Storage, "getItem">,
): ChainFilter {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null");
    const within =
      typeof saved?.within === "number" && saved.within > 0
        ? saved.within
        : null;
    return { within, activeDelta: saved?.activeDelta === true };
  } catch {
    return { ...DEFAULT_CHAIN_FILTER };
  }
}

export function saveChainFilter(
  storage: Pick<Storage, "setItem">,
  filter: ChainFilter,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(filter));
}
