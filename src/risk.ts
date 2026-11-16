import { formatMoney } from "./format";
import type { Snapshot } from "./equityHistory";
import { type Account, CONTRACT_SIZE, equity } from "./portfolio";
import { sectorOf } from "./sectors";

/** A holding's share of the account above this is flagged as concentrated. */
export const CONCENTRATED = 0.25;

export interface Exposure {
  name: string;
  /** Market value (positive for longs, negative for shorts). */
  value: number;
  /** |value| as a share of the account. */
  share: number;
}

export interface HoldingRisk extends Exposure {
  long: boolean;
  /** What it would lose if its stop filled at the stop price; null with no stop. */
  stopLoss: number | null;
}

export interface RiskReport {
  accountValue: number;
  cash: number;
  /** Longs + shorts + options, as a share of the account. */
  invested: number;
  longValue: number;
  shortValue: number;
  optionsValue: number;
  holdings: HoldingRisk[];
  sectors: Exposure[];
  /** Total loss if every stop filled, for holdings that have one. */
  stopRisk: number;
  /** Holdings with no stop loss set. */
  noStop: string[];
}

/** Where the account's money is, and what it could lose. */
export function riskReport(
  account: Account,
  prices: Record<string, number>,
): RiskReport {
  const accountValue = equity(account, prices);
  const holdings: HoldingRisk[] = Object.values(account.positions).map(
    (position) => {
      const price = prices[position.symbol] ?? position.averageCost;
      const value = position.quantity * price;
      const long = position.quantity > 0;
      const stop = position.stopLoss;
      return {
        name: position.symbol,
        value,
        share: accountValue > 0 ? Math.abs(value) / accountValue : 0,
        long,
        // A stop above the price on a long (or below on a short) would fill at once,
        // so the loss is never counted as negative.
        stopLoss:
          stop === undefined
            ? null
            : Math.max(
                0,
                (long ? price - stop : stop - price) *
                  Math.abs(position.quantity),
              ),
      };
    },
  );
  const optionsValue = Object.values(account.options).reduce(
    (total, option) =>
      total +
      Math.abs(option.quantity) *
        CONTRACT_SIZE *
        (prices[option.contractSymbol] ?? option.averageCost),
    0,
  );
  const bySector = new Map<string, number>();
  for (const holding of holdings) {
    const sector = sectorOf(holding.name);
    bySector.set(sector, (bySector.get(sector) ?? 0) + Math.abs(holding.value));
  }
  const longValue = holdings
    .filter((holding) => holding.long)
    .reduce((sum, holding) => sum + holding.value, 0);
  const shortValue = holdings
    .filter((holding) => !holding.long)
    .reduce((sum, holding) => sum + Math.abs(holding.value), 0);
  const share = (value: number) =>
    accountValue > 0 ? value / accountValue : 0;
  return {
    accountValue,
    cash: account.cash,
    invested: share(longValue + shortValue + optionsValue),
    longValue,
    shortValue,
    optionsValue,
    holdings: holdings.sort((a, b) => b.share - a.share),
    sectors: [...bySector]
      .map(([name, value]) => ({ name, value, share: share(value) }))
      .sort((a, b) => b.share - a.share),
    stopRisk: holdings.reduce(
      (sum, holding) => sum + (holding.stopLoss ?? 0),
      0,
    ),
    noStop: holdings
      .filter((holding) => holding.stopLoss === null)
      .map((holding) => holding.name),
  };
}

/** The worst fall from a peak in the account's history, and how far below the peak it is now. */
export function drawdown(history: Snapshot[]): {
  worst: number;
  current: number;
  peak: number | null;
} {
  let peak = -Infinity;
  let worst = 0;
  for (const snapshot of history) {
    peak = Math.max(peak, snapshot.value);
    if (peak > 0) worst = Math.min(worst, snapshot.value / peak - 1);
  }
  const last = history[history.length - 1];
  return {
    worst,
    current: last && peak > 0 ? last.value / peak - 1 : 0,
    peak: Number.isFinite(peak) ? peak : null,
  };
}

/**
 * Beta: how much a stock tends to move when the market moves 1%, from daily
 * closes on the same days (oldest first). Null with under 20 days.
 */
export function beta(
  stockCloses: number[],
  marketCloses: number[],
): number | null {
  const days = Math.min(stockCloses.length, marketCloses.length);
  const stock = stockCloses.slice(-days);
  const market = marketCloses.slice(-days);
  const returns = (closes: number[]) =>
    closes.slice(1).map((close, i) => close / closes[i] - 1);
  const s = returns(stock);
  const m = returns(market);
  if (m.length < 20) return null;
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const sMean = mean(s);
  const mMean = mean(m);
  let covariance = 0;
  let variance = 0;
  for (let i = 0; i < m.length; i++) {
    covariance += (s[i] - sMean) * (m[i] - mMean);
    variance += (m[i] - mMean) ** 2;
  }
  return variance > 0 ? covariance / variance : null;
}

/**
 * The account's sensitivity to the market: each holding's beta weighted by
 * its value (shorts count against). Null when nothing held has a beta.
 */
export function portfolioBeta(
  holdings: HoldingRisk[],
  betas: Record<string, number | null>,
  accountValue: number,
): number | null {
  let total = 0;
  let counted = false;
  for (const holding of holdings) {
    const b = betas[holding.name];
    if (b === null || b === undefined) continue;
    total += b * holding.value;
    counted = true;
  }
  return counted && accountValue > 0 ? total / accountValue : null;
}

/** Plain-words warnings, most serious first. */
export function riskWarnings(
  report: RiskReport,
  fall: { worst: number; current: number },
): string[] {
  const warnings: string[] = [];
  const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;
  for (const holding of report.holdings) {
    if (holding.share > CONCENTRATED) {
      warnings.push(
        `${percent(holding.share)} of your account is in ${holding.name}. A bad day for that one stock would hit you hard.`,
      );
    }
  }
  for (const name of report.noStop) {
    warnings.push(
      `${name} has no stop loss, so there's no limit on what it could lose. Set one in the exit plan on Trade.`,
    );
  }
  const sector = report.sectors[0];
  if (
    sector &&
    report.sectors.length > 0 &&
    sector.share > 0.5 &&
    sector.name !== "Index funds"
  ) {
    warnings.push(
      `${percent(sector.share)} of your account is in ${sector.name}. If that whole sector drops, most of your holdings drop together.`,
    );
  }
  if (report.accountValue > 0 && report.stopRisk / report.accountValue > 0.05) {
    warnings.push(
      `If every stop hit, you'd lose ${formatMoney(report.stopRisk)} (${percent(report.stopRisk / report.accountValue)} of the account). Many traders keep this under 5%.`,
    );
  }
  if (fall.current <= -0.05) {
    warnings.push(
      `Your account is ${percent(-fall.current)} below its peak. Smaller trades for a while can help you recover without digging deeper.`,
    );
  }
  return warnings;
}
