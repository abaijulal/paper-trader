/** Plain-words helpers for the About tab on Trade. */

/** 5117071851520 becomes "$5.12T", 9453209600 "$9.45B". */
export function bigMoney(value: number): string {
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/** Where `price` sits in its 52-week range: 0 at the low, 1 at the high, kept inside. */
export function rangePosition(
  price: number,
  low: number,
  high: number,
): number {
  if (!(high > low)) return 0.5;
  return Math.min(1, Math.max(0, (price - low) / (high - low)));
}

/** "12% below its 52-week high", or "at a new 52-week high". */
export function rangeText(price: number, low: number, high: number): string {
  if (price >= high) return "At a new 52-week high.";
  if (price <= low) return "At a new 52-week low.";
  const fromHigh = (high - price) / high;
  const fromLow = (price - low) / low;
  return fromHigh <= fromLow
    ? `${Math.round(fromHigh * 100)}% below its 52-week high.`
    : `${Math.round(fromLow * 100)}% above its 52-week low.`;
}

/** A one-line reading of the P/E, for beginners. */
export function peText(pe: number | null): string {
  if (pe === null) return "No P/E: it isn't profitable, or it's a fund.";
  if (pe < 15) return "Cheap next to its profits, compared with most stocks.";
  if (pe <= 30) return "About average next to its profits.";
  return "Pricey next to its profits: buyers expect fast growth.";
}

/** A one-line reading of beta. */
export function betaText(beta: number | null): string {
  if (beta === null) return "";
  if (beta < 0.8) return "Moves less than the market.";
  if (beta <= 1.2) return "Moves about like the market.";
  return `Swings about ${beta.toFixed(1)}× as much as the market.`;
}
