import { formatMoney } from "./format";
import type { Trade } from "./portfolio";
import { type ClosedTrade, closedTrades } from "./tradeStats";

const MINUTE = 60_000;
/** A new trade this soon after a loss counts as "right after" it. */
export const AFTER_LOSS_MS = 15 * MINUTE;
/** The warning shows for trades even sooner than that. */
const QUICK_MS = 5 * MINUTE;
const STREAK = 3;
const BIG_FACTOR = 1.5;

/** Closed stock round trips, oldest first. */
const stockRoundTrips = (trades: Trade[]): ClosedTrade[] =>
  closedTrades(trades.filter((trade) => trade.contract === undefined));

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Reasons to pause before opening a new trade: right after a loss, after
 * several losses in a row, or bigger than usual soon after a loss. Empty
 * when nothing stands out. `orderValue` is shares × price of the new order.
 */
export function revengeWarnings(
  trades: Trade[],
  orderValue: number,
  now: number,
): string[] {
  const closed = stockRoundTrips(trades);
  const last = closed[closed.length - 1];
  const warnings: string[] = [];
  if (!last) return warnings;

  const sinceLast = now - last.closedAt;
  if (last.pnl < 0 && sinceLast <= QUICK_MS) {
    const minutes = Math.max(1, Math.round(sinceLast / MINUTE));
    warnings.push(
      `You closed a ${formatMoney(-last.pnl)} loss on ${last.symbol} ${minutes} minute${minutes === 1 ? "" : "s"} ago. Trades placed right after a loss are often about winning the money back, not a real setup.`,
    );
  }

  const recent = closed.slice(-STREAK);
  if (
    recent.length === STREAK &&
    recent.every((trade) => trade.pnl < 0) &&
    sinceLast <= 24 * 60 * MINUTE
  ) {
    warnings.push(
      `That's ${STREAK} losing trades in a row. Many traders stop for the day after a streak like this.`,
    );
  }

  // Opening trades are the ones that didn't lock in a profit or loss.
  const usual = trades
    .filter(
      (trade) =>
        trade.contract === undefined && trade.realizedPnl === undefined,
    )
    .slice(0, 10)
    .map((trade) => trade.quantity * trade.price);
  const lossLately = closed.some(
    (trade) => trade.pnl < 0 && now - trade.closedAt <= AFTER_LOSS_MS * 2,
  );
  if (usual.length >= 3 && lossLately) {
    const typical = median(usual);
    if (orderValue > typical * BIG_FACTOR) {
      warnings.push(
        `This trade (${formatMoney(orderValue)}) is ${(orderValue / typical).toFixed(1)}× your usual size (${formatMoney(typical)}), soon after a loss.`,
      );
    }
  }
  return warnings;
}

export interface GroupResult {
  trades: number;
  winRate: number | null;
  averagePnl: number | null;
}

function summarize(trades: ClosedTrade[]): GroupResult {
  if (trades.length === 0)
    return { trades: 0, winRate: null, averagePnl: null };
  return {
    trades: trades.length,
    winRate: trades.filter((trade) => trade.pnl > 0).length / trades.length,
    averagePnl:
      trades.reduce((sum, trade) => sum + trade.pnl, 0) / trades.length,
  };
}

/**
 * Splits closed trades into ones opened within 15 minutes after closing a
 * loss, and the rest, so Analysis can show whether trading right after a
 * loss goes worse.
 */
export function afterLossResults(closed: ClosedTrade[]): {
  afterLoss: GroupResult;
  others: GroupResult;
} {
  const lossTimes = closed
    .filter((trade) => trade.pnl < 0)
    .map((trade) => trade.closedAt);
  const isAfterLoss = (trade: ClosedTrade) =>
    lossTimes.some(
      (time) =>
        trade.openedAt >= time && trade.openedAt - time <= AFTER_LOSS_MS,
    );
  return {
    afterLoss: summarize(closed.filter(isAfterLoss)),
    others: summarize(closed.filter((trade) => !isAfterLoss(trade))),
  };
}
