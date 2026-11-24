import { normalCdf, RISK_FREE_RATE } from "../server/blackScholes";
import { type Leg, strategyPnl, summarize } from "./optionStrategies";

/**
 * The chance the stock finishes below `price` at expiration, if it moves as
 * much as `volatility` (yearly, e.g. 0.3) says: the same bell curve
 * Black-Scholes uses to price options.
 */
export function chanceBelow(
  price: number,
  spot: number,
  volatility: number,
  years: number,
  rate = RISK_FREE_RATE,
): number {
  if (price <= 0) return 0;
  if (price === Infinity) return 1;
  const spread = volatility * Math.sqrt(years);
  const d2 =
    (Math.log(spot / price) + (rate - (volatility * volatility) / 2) * years) /
    spread;
  return 1 - normalCdf(d2);
}

/**
 * The chance a strategy ends with a profit at expiration, from 0 to 1. The
 * profit or loss only changes sign at a breakeven, so the price line splits
 * into stretches that are all profit or all loss; this adds up the chance of
 * finishing in each profitable one. Null without a price, volatility, or time.
 */
export function chanceOfProfit(
  legs: Leg[],
  spot: number,
  volatility: number,
  years: number,
): number | null {
  if (legs.length === 0 || !(spot > 0 && volatility > 0 && years > 0)) {
    return null;
  }
  const edges = [0, ...summarize(legs, 1).breakevens, Infinity];
  let chance = 0;
  for (let index = 1; index < edges.length; index++) {
    const [low, high] = [edges[index - 1], edges[index]];
    if (!(high > low)) continue;
    const inside = high === Infinity ? low * 2 + 1 : (low + high) / 2;
    if (strategyPnl(legs, 1, inside) > 0) {
      chance +=
        chanceBelow(high, spot, volatility, years) -
        chanceBelow(low, spot, volatility, years);
    }
  }
  return Math.min(1, Math.max(0, chance));
}

/** "38%", or "under 1%" / "over 99%" at the ends, so it never claims a sure thing. */
export function chanceText(chance: number): string {
  if (chance < 0.005) return "under 1%";
  if (chance > 0.995) return "over 99%";
  return `${Math.round(chance * 100)}%`;
}

/** The hover explanation. */
export function chanceDetail(volatility: number): string {
  return (
    `How often the stock would finish past the breakeven if it moves as much as options expect (IV ${Math.round(volatility * 100)}%). ` +
    `It's the options market's odds, not a forecast: it ignores trends and news, and assumes you hold to expiration.`
  );
}
