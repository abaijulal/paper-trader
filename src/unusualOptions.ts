import { daysUntil } from "../server/optionDates";
import type { OptionChain, OptionQuote } from "./marketApi";

/** Contracts need at least this many traded today to count, so tiny trades don't show up. */
export const MIN_UNUSUAL_VOLUME = 500;
/** Today's volume must be at least this many times the open interest. */
export const MIN_UNUSUAL_RATIO = 2;
/**
 * For funds, also at least this share of all the contracts traded at that
 * expiration today, so SPY and QQQ only flag their standouts: a fixed 500 is
 * tiny next to SPY's hundreds of thousands. Stocks keep the plain rule.
 */
export const MIN_UNUSUAL_SHARE = 0.02;

export interface UnusualContract {
  quote: OptionQuote;
  /** Today's volume divided by open interest; open interest of 0 counts as 1. */
  ratio: number;
}

/**
 * Contracts trading at least twice as much today as all the open positions in
 * them, which means mostly new bets, and at least 500. For a fund, it must
 * also be at least 2% of everything traded at that expiration today. Open interest is counted once a day, before the open,
 * so this compares today's trading with yesterday's positions. Estimated
 * chains have no volume, so they never show any. Contracts expiring today or
 * tomorrow are left out: most of their trading opens and closes within a day,
 * so they nearly always trade far more than their open interest. Biggest
 * volume first.
 */
export function unusualActivity(
  chain: OptionChain,
  nowSeconds: number,
  minVolume = MIN_UNUSUAL_VOLUME,
): UnusualContract[] {
  if (expiresTooSoon(chain, nowSeconds)) return [];
  const quotes = [...chain.calls, ...chain.puts];
  const traded = quotes.reduce((sum, quote) => sum + (quote.volume ?? 0), 0);
  const needed = chain.isFund
    ? Math.max(minVolume, MIN_UNUSUAL_SHARE * traded)
    : minVolume;
  return quotes
    .flatMap((quote) => {
      const volume = quote.volume ?? 0;
      const open = quote.openInterest ?? 0;
      return volume >= needed && volume >= MIN_UNUSUAL_RATIO * open
        ? [{ quote, ratio: volume / Math.max(open, 1) }]
        : [];
    })
    .sort((a, b) => (b.quote.volume ?? 0) - (a.quote.volume ?? 0));
}

/** True when the chain's contracts expire today or tomorrow (or have already). */
export const expiresTooSoon = (chain: OptionChain, nowSeconds: number) =>
  daysUntil(chain.expiration, nowSeconds) <= 1;

/** "12.4K", "850". */
const count = (value: number) =>
  value >= 10_000
    ? `${(value / 1000).toFixed(0)}K`
    : value >= 1000
      ? `${(value / 1000).toFixed(1)}K`
      : String(value);

/** "12.4K traded today vs 3.1K open (4.0×)" or "...vs none open (new)". */
export function unusualText(item: UnusualContract): string {
  const volume = item.quote.volume ?? 0;
  const open = item.quote.openInterest ?? 0;
  return open === 0
    ? `${count(volume)} traded today, none open before (all new)`
    : `${count(volume)} traded today vs ${count(open)} open (${item.ratio.toFixed(1)}×)`;
}
