/** Black-Scholes prices and Greeks for European options (a standard estimate for US stock options). */

export type OptionType = "call" | "put";

export interface OptionInputs {
  type: OptionType;
  /** Stock price. */
  spot: number;
  strike: number;
  /** Years until expiration. */
  years: number;
  /** Implied volatility, e.g. 0.3 for 30%. */
  volatility: number;
  /** Risk-free rate, e.g. 0.04 for 4%. */
  rate: number;
}

export interface Greeks {
  /** Change in option price per $1 move in the stock. */
  delta: number;
  /** Change in delta per $1 move in the stock. */
  gamma: number;
  /** Change in option price per day that passes. */
  theta: number;
  /** Change in option price per 1 point (1%) rise in volatility. */
  vega: number;
}

export const RISK_FREE_RATE = 0.04;
const DAYS_PER_YEAR = 365;

/** Standard normal cumulative distribution (Abramowitz and Stegun 26.2.17, accurate to about 1e-7). */
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly =
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = normalPdf(x) * poly;
  return x >= 0 ? 1 - tail : tail;
}

function normalPdf(x: number): number {
  return Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI);
}

function d1d2({ spot, strike, years, volatility, rate }: OptionInputs) {
  const spread = volatility * Math.sqrt(years);
  const d1 =
    (Math.log(spot / strike) + (rate + (volatility * volatility) / 2) * years) /
    spread;
  return { d1, d2: d1 - spread };
}

export function optionPrice(inputs: OptionInputs): number {
  const { type, spot, strike, years, rate } = inputs;
  const intrinsic =
    type === "call" ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  if (years <= 0 || inputs.volatility <= 0) return intrinsic;
  const { d1, d2 } = d1d2(inputs);
  const discount = strike * Math.exp(-rate * years);
  return type === "call"
    ? spot * normalCdf(d1) - discount * normalCdf(d2)
    : discount * normalCdf(-d2) - spot * normalCdf(-d1);
}

export function optionGreeks(inputs: OptionInputs): Greeks {
  const { type, spot, strike, years, volatility, rate } = inputs;
  const { d1, d2 } = d1d2(inputs);
  const density = normalPdf(d1);
  const discount = strike * Math.exp(-rate * years);
  const decay = -(spot * density * volatility) / (2 * Math.sqrt(years));
  const thetaPerYear =
    type === "call"
      ? decay - rate * discount * normalCdf(d2)
      : decay + rate * discount * normalCdf(-d2);
  return {
    delta: type === "call" ? normalCdf(d1) : normalCdf(d1) - 1,
    gamma: density / (spot * volatility * Math.sqrt(years)),
    theta: thetaPerYear / DAYS_PER_YEAR,
    vega: (spot * density * Math.sqrt(years)) / 100,
  };
}

/** Annualized volatility from daily closing prices, used when no implied volatility is available. */
export function historicalVolatility(closes: number[]): number {
  const returns: number[] = [];
  for (let index = 1; index < closes.length; index++) {
    returns.push(Math.log(closes[index] / closes[index - 1]));
  }
  if (returns.length < 2) return 0.3;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance =
    returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
    (returns.length - 1);
  return Math.sqrt(variance * 252);
}
