import { formatExpiration } from "../server/optionDates";
import {
  type ExpectedMove,
  expectedMove,
  moveText,
  pickExpiration,
} from "./expectedMove";
import {
  type EarningsMoves,
  fetchEarningsMoves,
  fetchOptionChain,
} from "./marketApi";

/** Option prices move all day; reuse a measurement for this long. */
const FRESH_MS = 10 * 60_000;
const cache = new Map<string, { at: number; move: ExpectedMove | null }>();

/**
 * The expected move for `symbol` to the first expiration after `after`
 * (seconds, e.g. an earnings date), or to the first at least 2 days away.
 * Null when the stock has no listed options or no usable prices.
 */
export async function loadExpectedMove(
  symbol: string,
  after?: number,
): Promise<ExpectedMove | null> {
  const key = `${symbol} ${after ?? ""}`;
  const saved = cache.get(key);
  if (saved && Date.now() - saved.at < FRESH_MS) return saved.move;
  let move: ExpectedMove | null = null;
  try {
    const nearest = await fetchOptionChain(symbol);
    const target = pickExpiration(
      nearest.expirations,
      Date.now() / 1000,
      after,
    );
    if (target !== null) {
      const chain =
        target === nearest.expiration
          ? nearest
          : await fetchOptionChain(symbol, target);
      // Estimated chains are made from the stock's past swings, not real
      // option prices, so they say nothing about what's priced in.
      move = chain.source === "live" ? expectedMove(chain) : null;
    }
  } catch {
    move = null;
  }
  cache.set(key, { at: Date.now(), move });
  return move;
}

const historyCache = new Map<string, Promise<EarningsMoves | null>>();

/** How `symbol` moved after its last reports, loaded once a session; null if unavailable. */
export function loadEarningsMoves(
  symbol: string,
): Promise<EarningsMoves | null> {
  let saved = historyCache.get(symbol);
  if (!saved) {
    saved = fetchEarningsMoves(symbol).catch(() => null);
    historyCache.set(symbol, saved);
  }
  return saved;
}

/** "Options price in ±$9.12 (5.9%) by Fri, Nov 20: $145.20 to $163.44." */
export function moveSentence(move: ExpectedMove): string {
  const [amount, range] = moveText(move).split(": ");
  return `Options price in ${amount} by ${formatExpiration(move.expiration, Date.now() / 1000)}: ${range}.`;
}
