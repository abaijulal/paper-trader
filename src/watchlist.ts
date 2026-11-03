/** The watchlist the Ideas and Trade pages share. */

const WATCHLIST_KEY = "paper-watchlist-v1";
export const DEFAULT_WATCHLIST = [
  "AAPL",
  "MSFT",
  "NVDA",
  "TSLA",
  "AMZN",
  "META",
  "GOOGL",
  "AMD",
  "SPY",
  "QQQ",
];
export const MAX_WATCHLIST = 25;
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

export function loadWatchlist(storage: Pick<Storage, "getItem">): string[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(WATCHLIST_KEY) ?? "null");
    return Array.isArray(saved)
      ? saved.filter((item): item is string => typeof item === "string")
      : [...DEFAULT_WATCHLIST];
  } catch {
    return [...DEFAULT_WATCHLIST];
  }
}

/** Why a ticker can't be added, or null if it can. Expects an uppercased symbol. */
export function addProblem(list: string[], symbol: string): string | null {
  if (!TICKER.test(symbol)) return "Type a ticker symbol, like NFLX.";
  if (list.includes(symbol)) return `${symbol} is already on your watchlist.`;
  if (list.length >= MAX_WATCHLIST) {
    return `The watchlist holds up to ${MAX_WATCHLIST} tickers. Remove one first.`;
  }
  return null;
}

const listeners = new Set<() => void>();
let current: string[] | null = null;
let storage: Storage | null = null;

function shared(): string[] {
  storage ??= localStorage;
  current ??= loadWatchlist(storage);
  return current;
}

function update(next: string[]) {
  current = next;
  try {
    storage?.setItem(WATCHLIST_KEY, JSON.stringify(next));
  } catch {
    // Without storage the list lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}

/** The current watchlist, in the order the trader added them. */
export const watchlist = {
  get symbols(): readonly string[] {
    return shared();
  },
  /** Adds a ticker; returns why it couldn't, or null when added. */
  add(raw: string): string | null {
    const symbol = raw.trim().toUpperCase();
    const problem = addProblem(shared(), symbol);
    if (!problem) update([...shared(), symbol]);
    return problem;
  },
  remove(symbol: string): void {
    update(shared().filter((item) => item !== symbol));
  },
  /** Runs `listener` after every add or remove, from any page. */
  onChange(listener: () => void): void {
    listeners.add(listener);
  },
};
