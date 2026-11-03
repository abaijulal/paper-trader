import { formatSignedMoney } from "./format";
import { type ClosedTrade, tradeStats } from "./tradeStats";

export type SharpeRating = "Losing" | "Weak" | "Decent" | "Strong";

export interface SharpeReport {
  /** Average trade return divided by the spread of trade returns. */
  value: number;
  rating: SharpeRating;
  /** Where the marker sits on the bar, from 0 (left) to 1 (right). */
  position: number;
  /** Spread of trade returns, e.g. 0.03 for ±3%. */
  spread: number;
  tips: string[];
}

/** The bar runs from BAR_MIN to BAR_MAX; values past either end sit at the edge. */
export const BAR_MIN = -1;
export const BAR_MAX = 1.5;

/** Where each rating starts, per trade (not yearly, so it moves after every trade). */
export const RATING_STARTS: { rating: SharpeRating; from: number }[] = [
  { rating: "Losing", from: BAR_MIN },
  { rating: "Weak", from: 0 },
  { rating: "Decent", from: 0.25 },
  { rating: "Strong", from: 0.5 },
];

const MAX_TIPS = 3;
const WIDE_SPREAD = 0.05;

function ratingOf(value: number): SharpeRating {
  let rating: SharpeRating = "Losing";
  for (const band of RATING_STARTS)
    if (value >= band.from) rating = band.rating;
  return rating;
}

function suggestions(closed: ClosedTrade[], value: number, spread: number) {
  const stats = tradeStats(closed);
  const tips: string[] = [];
  if (value < 0) {
    tips.push(
      "Your average trade loses money. Trade smaller until you find a setup that wins more than it loses.",
    );
  }
  if (
    stats.averageWin !== null &&
    stats.averageLoss !== null &&
    -stats.averageLoss > stats.averageWin
  ) {
    tips.push(
      `Your average loss (${formatSignedMoney(stats.averageLoss)}) is bigger than your average win (${formatSignedMoney(stats.averageWin)}). Cut losers sooner or let winners run longer.`,
    );
  }
  if (stats.stopShare !== null && stats.stopShare < 0.5) {
    tips.push(
      `Only ${Math.round(stats.stopShare * 100)}% of your stock trades had a stop loss. A stop caps how bad one trade can get, which steadies your returns.`,
    );
  }
  if (spread > WIDE_SPREAD) {
    tips.push(
      `Your trade results swing a lot (±${(spread * 100).toFixed(1)}% per trade). Smaller positions or tighter stops make returns steadier and raise your Sharpe.`,
    );
  }
  if (stats.winRate !== null && stats.winRate < 0.4) {
    tips.push(
      `You win ${Math.round(stats.winRate * 100)}% of trades. Wait for your best setups instead of trading every move.`,
    );
  }
  if (tips.length === 0) {
    tips.push(
      "Your returns are steady for the risk you take. Keep doing what works, and size up slowly on your best setup.",
    );
  }
  return tips.slice(0, MAX_TIPS);
}

/** A per-trade Sharpe ratio with a rating and tips, or null with fewer than two closed trades. */
export function sharpeReport(closed: ClosedTrade[]): SharpeReport | null {
  if (closed.length < 2) return null;
  const returns = closed.map((trade) => trade.returnFraction);
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance =
    returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
  const spread = Math.sqrt(variance);
  // Identical returns have no spread: the top of the bar if they all won, the bottom if all lost, 0 if all broke even.
  const value = spread === 0 ? Math.sign(mean) * BAR_MAX : mean / spread;
  const clamped = Math.min(BAR_MAX, Math.max(BAR_MIN, value));
  return {
    value,
    rating: ratingOf(value),
    position: (clamped - BAR_MIN) / (BAR_MAX - BAR_MIN),
    spread,
    tips: suggestions(closed, value, spread),
  };
}
