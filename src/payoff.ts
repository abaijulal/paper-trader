import {
  optionPrice,
  type OptionType,
  RISK_FREE_RATE,
} from "../server/blackScholes";
import { CONTRACT_SIZE, intrinsicValue } from "./portfolio";

export interface PayoffInputs {
  type: OptionType;
  strike: number;
  /** Premium per share: paid when buying, received when selling. */
  premium: number;
  /** "sell" draws the seller's side: the mirror image of the buyer's. Buying when absent. */
  side?: "buy" | "sell";
  contracts: number;
  spot: number;
  /** Implied volatility for the "today" curve, if known. */
  volatility: number | null;
  /** Years until expiration, for the "today" curve. */
  years: number;
}

export interface PayoffPoint {
  price: number;
  atExpiration: number;
  /** Estimated profit if the stock moved there right now (null without a volatility). */
  today: number | null;
}

export function breakeven({ type, strike, premium }: PayoffInputs): number {
  return type === "call" ? strike + premium : strike - premium;
}

/** Profit or loss across a range of stock prices that covers the strike, breakeven, and today's price. */
export function payoffCurve(inputs: PayoffInputs, points = 80): PayoffPoint[] {
  const { type, strike, premium, contracts, spot, volatility, years } = inputs;
  const sign = inputs.side === "sell" ? -1 : 1;
  const anchors = [spot, strike, breakeven(inputs)];
  const low = Math.max(0, Math.min(...anchors) * 0.88);
  const high = Math.max(...anchors) * 1.12;
  const shares = contracts * CONTRACT_SIZE;
  return Array.from({ length: points }, (_, index) => {
    const price = low + ((high - low) * index) / (points - 1);
    const today =
      volatility === null
        ? null
        : (optionPrice({
            type,
            spot: price,
            strike,
            years,
            volatility,
            rate: RISK_FREE_RATE,
          }) -
            premium) *
          shares *
          sign;
    return {
      price,
      atExpiration:
        (intrinsicValue({ type, strike }, price) - premium) * shares * sign,
      today,
    };
  });
}
