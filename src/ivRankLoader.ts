import {
  atmImpliedVolatility,
  type IvRank,
  ivRank,
  pickIvExpiration,
  rollingVolatility,
} from "./ivRank";
import { fetchChart, fetchOptionChain } from "./marketApi";

/** Option prices move all day; reuse a measurement for this long. */
const FRESH_MS = 10 * 60_000;
const cache = new Map<string, { at: number; rank: IvRank | null }>();

/**
 * IV rank for `symbol`, measured on the expiration closest to a month out.
 * Null when the stock has no live option prices or not enough history.
 */
export async function loadIvRank(symbol: string): Promise<IvRank | null> {
  const saved = cache.get(symbol);
  if (saved && Date.now() - saved.at < FRESH_MS) return saved.rank;
  let rank: IvRank | null = null;
  try {
    const nearest = await fetchOptionChain(symbol);
    const target = pickIvExpiration(nearest.expirations, Date.now() / 1000);
    const [chain, daily] = await Promise.all([
      target === null || target === nearest.expiration
        ? nearest
        : fetchOptionChain(symbol, target),
      fetchChart(symbol, "1D"),
    ]);
    // Estimated chains get their IV from the stock's own past swings, so
    // comparing them with those swings would say nothing.
    const iv = chain.source === "live" ? atmImpliedVolatility(chain) : null;
    rank =
      iv === null
        ? null
        : ivRank(iv, rollingVolatility(daily.candles.map((c) => c.close)));
  } catch {
    rank = null;
  }
  cache.set(symbol, { at: Date.now(), rank });
  return rank;
}
