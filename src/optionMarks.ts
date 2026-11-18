import type { Greeks } from "../server/blackScholes";
import { hasExpired } from "../server/optionDates";
import {
  fetchOptionChain,
  fetchQuotes,
  type OptionChain,
  type OptionQuote,
} from "./marketApi";
import { settleExpiredOptions } from "./portfolio";
import { setAccount, setMarks, setQuotes, store } from "./store";

/** The fair price of a contract: halfway between bid and ask, or the last trade if there's no market. */
export function optionMark(quote: OptionQuote): number {
  return quote.bid > 0 && quote.ask > 0
    ? (quote.bid + quote.ask) / 2
    : quote.last;
}

/** The latest Greeks (per share) of contracts the account holds, by contract symbol. */
export const heldGreeks: Record<string, Greeks> = {};
/** The latest implied volatility of contracts the account holds, by contract symbol. */
export const heldVolatility: Record<string, number> = {};

/** Saves the marks and Greeks of any contracts in `chain` that the account holds. */
export function recordHeldMarks(chain: OptionChain): void {
  const marks: Record<string, number> = {};
  for (const quote of [...chain.calls, ...chain.puts]) {
    if (store.account.options[quote.contractSymbol]) {
      marks[quote.contractSymbol] = optionMark(quote);
      if (quote.greeks) heldGreeks[quote.contractSymbol] = quote.greeks;
      if (quote.impliedVolatility) {
        heldVolatility[quote.contractSymbol] = quote.impliedVolatility;
      }
    }
  }
  if (Object.keys(marks).length > 0) setMarks(marks);
}

/**
 * Settles held options that have expired, then refreshes marks for the rest.
 * `alreadyFresh` names a symbol and expiration the caller just fetched.
 */
export async function refreshHeldOptions(alreadyFresh?: {
  symbol: string;
  expiration: number;
}): Promise<void> {
  const now = Date.now() / 1000;
  const held = Object.values(store.account.options);
  const expired = held.filter((option) => hasExpired(option.expiration, now));
  if (expired.length > 0) {
    try {
      setQuotes(
        await fetchQuotes([...new Set(expired.map((o) => o.underlying))]),
      );
      const settled = settleExpiredOptions(store.account, store.prices, now);
      if (settled !== store.account) setAccount(settled);
    } catch {
      // Settle on a later refresh, once the stock price is known.
    }
  }

  const groups = new Map<string, { symbol: string; expiration: number }>();
  for (const option of Object.values(store.account.options)) {
    if (
      option.underlying === alreadyFresh?.symbol &&
      option.expiration === alreadyFresh.expiration
    ) {
      continue;
    }
    groups.set(`${option.underlying} ${option.expiration}`, {
      symbol: option.underlying,
      expiration: option.expiration,
    });
  }
  await Promise.all(
    [...groups.values()].map(async ({ symbol, expiration }) => {
      try {
        recordHeldMarks(await fetchOptionChain(symbol, expiration));
      } catch {
        // Keep the last mark; the next refresh tries again.
      }
    }),
  );
}
