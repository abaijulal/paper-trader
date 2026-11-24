import { daysUntil } from "../server/optionDates";
import type { OptionChain } from "./marketApi";

/** Trading days in a month: each past swing is measured over this many days. */
export const SWING_WINDOW = 21;
const TRADING_DAYS_PER_YEAR = 252;
/** Below this the chain is about to expire and its IV swings wildly. */
const MIN_DAYS = 7;
const TARGET_DAYS = 30;

export type IvVerdict = "cheap" | "normal" | "expensive";

/** Today's option prices compared with how much the stock really moved over the past year. */
export interface IvRank {
  /** At-the-money implied volatility, e.g. 0.28 for 28%. */
  iv: number;
  /** 0 when IV equals the calmest month of the year, 100 at the wildest. */
  rank: number;
  /** The calmest and wildest month's real swing, as yearly volatility. */
  low: number;
  high: number;
  /** The last month's real swing. */
  recent: number;
  verdict: IvVerdict;
}

const standardDeviation = (values: number[]) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const squares = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return Math.sqrt(squares / (values.length - 1));
};

/**
 * How much the stock swung in each run of `window` trading days, as yearly
 * volatility (the same units as implied volatility), oldest first.
 */
export function rollingVolatility(
  closes: number[],
  window = SWING_WINDOW,
): number[] {
  const returns: number[] = [];
  for (let index = 1; index < closes.length; index++) {
    if (closes[index] > 0 && closes[index - 1] > 0) {
      returns.push(Math.log(closes[index] / closes[index - 1]));
    }
  }
  const swings: number[] = [];
  for (let end = window; end <= returns.length; end++) {
    swings.push(
      standardDeviation(returns.slice(end - window, end)) *
        Math.sqrt(TRADING_DAYS_PER_YEAR),
    );
  }
  return swings;
}

/**
 * The chain's at-the-money implied volatility: the call and put at the strike
 * nearest the stock price, averaged. Null when no strike near it has an IV.
 */
export function atmImpliedVolatility(chain: OptionChain): number | null {
  const spot = chain.underlyingPrice;
  if (!(spot > 0)) return null;
  const byStrike = new Map<number, number[]>();
  for (const quote of [...chain.calls, ...chain.puts]) {
    if (quote.impliedVolatility === null) continue;
    const list = byStrike.get(quote.strike) ?? [];
    list.push(quote.impliedVolatility);
    byStrike.set(quote.strike, list);
  }
  const nearest = [...byStrike.keys()].sort(
    (a, b) => Math.abs(a - spot) - Math.abs(b - spot),
  )[0];
  // A strike more than 10% away isn't at the money; its IV would mislead.
  if (nearest === undefined || Math.abs(nearest - spot) / spot > 0.1) {
    return null;
  }
  const ivs = byStrike.get(nearest)!;
  return ivs.reduce((sum, iv) => sum + iv, 0) / ivs.length;
}

/** The expiration closest to a month away, skipping ones under a week out when there's a later one. */
export function pickIvExpiration(
  expirations: number[],
  nowSeconds: number,
): number | null {
  const later = expirations.filter(
    (date) => daysUntil(date, nowSeconds) >= MIN_DAYS,
  );
  const pool = later.length > 0 ? later : expirations;
  const distance = (date: number) =>
    Math.abs(daysUntil(date, nowSeconds) - TARGET_DAYS);
  return [...pool].sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

/**
 * Where `iv` sits in the past year's range of real monthly swings: 0 at the
 * calmest month, 100 at the wildest (clamped). Under 30 is cheap, over 70
 * expensive. Null with less than about two months of swings to compare.
 */
export function ivRank(iv: number, swings: number[]): IvRank | null {
  if (!(iv > 0) || swings.length < 20) return null;
  const low = Math.min(...swings);
  const high = Math.max(...swings);
  if (!(high > low)) return null;
  const rank = Math.round(
    Math.min(100, Math.max(0, ((iv - low) / (high - low)) * 100)),
  );
  return {
    iv,
    rank,
    low,
    high,
    recent: swings[swings.length - 1],
    verdict: rank < 30 ? "cheap" : rank > 70 ? "expensive" : "normal",
  };
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

const VERDICT_TEXT: Record<IvVerdict, string> = {
  cheap: "options look cheap: buying them costs less than usual",
  normal: "options are priced about normally",
  expensive: "options look expensive: selling them pays more than usual",
};

/** "IV 28% · rank 72 of 100 · options look expensive: …". */
export function ivRankText(result: IvRank): string {
  return `IV ${percent(result.iv)} · rank ${result.rank} of 100 · ${VERDICT_TEXT[result.verdict]}`;
}

/** The hover explanation, with this stock's numbers. */
export function ivRankDetail(result: IvRank): string {
  return (
    `Implied volatility (IV) is how much the options market expects the stock to swing, as a yearly figure. ` +
    `Over the past year this stock's real monthly swing ranged from ${percent(result.low)} to ${percent(result.high)}, ` +
    `and the last month's was ${percent(result.recent)}. Today's IV of ${percent(result.iv)} sits ${result.rank}% of the way up that range. ` +
    `Options usually cost a little more than the moves that follow, so a rank in the middle is normal.`
  );
}
