/** How many shares to trade so a stopped-out trade loses a set share of the account. */
export interface PositionSize {
  shares: number;
  /** Dollars lost per share if the stop is hit. */
  riskPerShare: number;
  /** The most the trader wanted to lose: riskPercent of the account. */
  riskBudget: number;
  /** What `shares` would actually lose at the stop (a little under the budget, from rounding down). */
  riskAtStop: number;
  /** True when there isn't enough cash for the full size, so `shares` was cut to what's affordable. */
  limitedByCash: boolean;
}

export const DEFAULT_RISK_PERCENT = 1;

/** Why a risk percent can't be used, or null if it can. */
export function riskPercentProblem(percent: number): string | null {
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
    return "Type a risk between 0.1% and 100%. Many traders use 1%.";
  }
  return null;
}

/**
 * Sizes a trade from the account value, the share of it to risk, the entry
 * price, and the stop. Works for a buy (stop below) or a short (stop above).
 * Returns why it can't size it when the inputs don't make sense.
 */
export function sizePosition(input: {
  accountValue: number;
  riskPercent: number;
  entry: number;
  stop: number;
  /** Cash available to trade; shares are capped so the order is affordable. */
  available: number;
}): PositionSize | string {
  const { accountValue, riskPercent, entry, stop, available } = input;
  const percentProblem = riskPercentProblem(riskPercent);
  if (percentProblem) return percentProblem;
  if (!(entry > 0)) return "Waiting for a price.";
  if (!(stop > 0)) return "Set a stop loss to size the trade.";
  const riskPerShare = Math.abs(entry - stop);
  if (riskPerShare < 0.01) {
    return "Your stop is at the price. Move it below to buy, or above to short.";
  }
  const riskBudget = (accountValue * riskPercent) / 100;
  const wanted = Math.floor(riskBudget / riskPerShare);
  const affordable = Math.max(0, Math.floor(available / entry));
  const shares = Math.min(wanted, affordable);
  if (wanted < 1) {
    return `Even 1 share risks ${riskPerShare.toFixed(2)}, more than ${riskPercent}% of the account. Move the stop closer or risk more.`;
  }
  if (shares < 1) return "Not enough cash for even 1 share.";
  return {
    shares,
    riskPerShare,
    riskBudget,
    riskAtStop: shares * riskPerShare,
    limitedByCash: shares < wanted,
  };
}
