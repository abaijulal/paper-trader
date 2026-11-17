import { daysUntil } from "../server/optionDates";
import type { OptionChain, OptionQuote } from "./marketApi";

/** A contract's fair price: halfway between bid and ask, or the last trade without a market. */
const mark = (quote: OptionQuote) =>
  quote.bid > 0 && quote.ask > 0 ? (quote.bid + quote.ask) / 2 : quote.last;

/** How far the options market expects a stock to move by an expiration. */
export interface ExpectedMove {
  symbol: string;
  /** Seconds since 1970, the expiration it's measured to. */
  expiration: number;
  /** The stock price it was measured from. */
  spot: number;
  /** The at-the-money strike whose call and put were used. */
  strike: number;
  /** Dollars either way: the price of the at-the-money call plus put. */
  move: number;
  /** `move` as a fraction of the price, e.g. 0.059 for 5.9%. */
  fraction: number;
  low: number;
  high: number;
}

/**
 * The expected move from a chain: the price of the at-the-money straddle
 * (one call plus one put at the strike nearest the price). Traders read it as
 * the move the market has priced in, up or down. Null when there's no strike
 * with prices on both sides.
 */
export function expectedMove(chain: OptionChain): ExpectedMove | null {
  const spot = chain.underlyingPrice;
  if (!(spot > 0)) return null;
  const puts = new Map(chain.puts.map((put) => [put.strike, put]));
  const pairs = chain.calls
    .filter((call) => puts.has(call.strike))
    .map((call) => ({
      strike: call.strike,
      call: mark(call),
      put: mark(puts.get(call.strike)!),
    }))
    .filter((pair) => pair.call > 0 && pair.put > 0)
    .sort((a, b) => Math.abs(a.strike - spot) - Math.abs(b.strike - spot));
  const nearest = pairs[0];
  if (!nearest) return null;
  const move = nearest.call + nearest.put;
  return {
    symbol: chain.symbol,
    expiration: chain.expiration,
    spot,
    strike: nearest.strike,
    move,
    fraction: move / spot,
    low: Math.max(0, spot - move),
    high: spot + move,
  };
}

/**
 * Which expiration to measure to: the first on or after `after` (seconds,
 * e.g. an earnings date), or, without one, the first at least 2 days away,
 * since a day or less prices almost no move.
 */
export function pickExpiration(
  expirations: number[],
  nowSeconds: number,
  after?: number,
): number | null {
  const sorted = [...expirations].sort((a, b) => a - b);
  if (after !== undefined) {
    // The first expiration after the report's day, so the report falls
    // inside it whether it comes before the open or after the close.
    const day = Math.floor(after / 86_400) * 86_400;
    return sorted.find((date) => date > day) ?? null;
  }
  return sorted.find((date) => daysUntil(date, nowSeconds) >= 2) ?? null;
}

const money = (amount: number) => `$${amount.toFixed(2)}`;

/** "±$9.12 (5.9%): $145.20 to $163.44". */
export function moveText(move: ExpectedMove): string {
  return `±${money(move.move)} (${(move.fraction * 100).toFixed(1)}%): ${money(move.low)} to ${money(move.high)}`;
}
