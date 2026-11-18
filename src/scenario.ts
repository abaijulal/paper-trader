import { optionPrice, RISK_FREE_RATE } from "../server/blackScholes";
import { hasExpired, yearsUntil } from "../server/optionDates";
import { type Account, CONTRACT_SIZE, intrinsicValue } from "./portfolio";

/** What one stock moving by `change` (e.g. 0.05 for +5%) by tomorrow would do to the account. */
export interface Scenario {
  symbol: string;
  change: number;
  /** Dollars from shares (or a short) in the stock. */
  shares: number;
  /** Dollars from its options, re-priced at the new stock price a day later. */
  options: number;
  /** Contracts left out because their volatility hasn't loaded. */
  missing: number;
}

const DAY_SECONDS = 86_400;

/** The stocks a what-if can move: ones with shares, a short, or options held. */
export function scenarioSymbols(account: Account): string[] {
  return [
    ...new Set([
      ...Object.values(account.positions).map((position) => position.symbol),
      ...Object.values(account.options).map((option) => option.underlying),
    ]),
  ].sort();
}

/**
 * The gain or loss if `symbol` is `change` away from `price` at tomorrow's
 * close. Options are re-priced with Black-Scholes at the new price, one day
 * closer to expiring, at their own implied volatility (`volatility`, by
 * contract symbol); one that expires by then is worth what it's in the money.
 * Each is measured against its mark now (`marks`), so a flat stock still shows
 * a day of time decay.
 */
export function scenario(
  account: Account,
  symbol: string,
  price: number,
  change: number,
  marks: Record<string, number>,
  volatility: Record<string, number>,
  nowSeconds: number,
): Scenario {
  const moved = price * (1 + change);
  const shares = (account.positions[symbol]?.quantity ?? 0) * (moved - price);
  let options = 0;
  let missing = 0;
  for (const option of Object.values(account.options)) {
    if (option.underlying !== symbol) continue;
    const tomorrow = nowSeconds + DAY_SECONDS;
    // yearsUntil never drops below an hour, so ask directly whether it's done.
    const expired = hasExpired(option.expiration, tomorrow);
    const vol = volatility[option.contractSymbol];
    if (!expired && !(vol > 0)) {
      missing += Math.abs(option.quantity);
      continue;
    }
    const later = expired
      ? intrinsicValue(option, moved)
      : optionPrice({
          type: option.type,
          spot: moved,
          strike: option.strike,
          years: yearsUntil(option.expiration, tomorrow),
          volatility: vol,
          rate: RISK_FREE_RATE,
        });
    const now = marks[option.contractSymbol] ?? option.averageCost;
    options += (later - now) * option.quantity * CONTRACT_SIZE;
  }
  return { symbol, change, shares, options, missing };
}

/** "+$1,240" or "−$380". */
export function signedDollars(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded < 0 ? "−" : "+"}$${Math.abs(rounded).toLocaleString("en-US")}`;
}
