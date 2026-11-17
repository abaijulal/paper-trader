import type { Greeks } from "../server/blackScholes";
import { type Account, CONTRACT_SIZE } from "./portfolio";

/** How much the account gains or loses per $1 move in one stock. */
export interface StockExposure {
  symbol: string;
  /** Dollars per $1 rise: shares count 1 each, options their delta × 100 a contract. */
  perDollar: number;
}

export interface PortfolioGreeks {
  /** Stocks with options held, biggest exposure first. */
  bySymbol: StockExposure[];
  /** Dollars gained (positive) or lost per day as time passes. */
  thetaPerDay: number;
  /** Dollars gained or lost per 1-point (1%) rise in volatility. */
  vegaPerPoint: number;
  /** Contracts whose Greeks haven't loaded yet, left out of the totals. */
  missing: number;
  /** Whether any options are held at all. */
  hasOptions: boolean;
}

/**
 * Adds up the Greeks of every option held (sold ones count against you), plus
 * the shares of those same stocks, so each stock's line is the account's whole
 * exposure to it. `greeks` is per share, by contract symbol.
 */
export function portfolioGreeks(
  account: Account,
  greeks: Record<string, Greeks>,
): PortfolioGreeks {
  const options = Object.values(account.options);
  const perDollar = new Map<string, number>();
  let thetaPerDay = 0;
  let vegaPerPoint = 0;
  let missing = 0;
  for (const option of options) {
    const found = greeks[option.contractSymbol];
    if (!found) {
      missing += Math.abs(option.quantity);
      continue;
    }
    const shares = option.quantity * CONTRACT_SIZE;
    perDollar.set(
      option.underlying,
      (perDollar.get(option.underlying) ?? 0) + found.delta * shares,
    );
    thetaPerDay += found.theta * shares;
    vegaPerPoint += found.vega * shares;
  }
  // Shares (or a short) in a stock that also has options move with them.
  for (const symbol of new Set(options.map((o) => o.underlying))) {
    const held = account.positions[symbol]?.quantity ?? 0;
    if (held !== 0) perDollar.set(symbol, (perDollar.get(symbol) ?? 0) + held);
  }
  return {
    bySymbol: [...perDollar.entries()]
      .map(([symbol, amount]) => ({ symbol, perDollar: amount }))
      .sort((a, b) => Math.abs(b.perDollar) - Math.abs(a.perDollar)),
    thetaPerDay,
    vegaPerPoint,
    missing,
    hasOptions: options.length > 0,
  };
}

const signed = (amount: number) =>
  `${amount < 0 ? "−" : "+"}$${Math.abs(amount).toFixed(0)}`;

/** The one-line summary, e.g. "Per $1 up: NVDA +$45 · Time decay −$18/day · Volatility +1%: +$30". */
export function greeksLine(summary: PortfolioGreeks): string {
  if (!summary.hasOptions) return "";
  const parts: string[] = [];
  if (summary.bySymbol.length > 0) {
    parts.push(
      `Per $1 up: ${summary.bySymbol
        .map((item) => `${item.symbol} ${signed(item.perDollar)}`)
        .join(", ")}`,
    );
    parts.push(`Time decay ${signed(summary.thetaPerDay)}/day`);
    parts.push(`Volatility +1%: ${signed(summary.vegaPerPoint)}`);
  }
  if (summary.missing > 0) {
    parts.push(
      `${summary.missing} contract${summary.missing === 1 ? "" : "s"} still loading`,
    );
  }
  return parts.join(" · ");
}
