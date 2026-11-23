import { CONTRACT_SIZE, type Trade, tradeLabel } from "./portfolio";

/** One closing trade matched with the trades it closed (oldest first): a sell closing buys, or a buy covering a short. */
export interface ClosedTrade {
  /** The id of the trade that closed it (a sell, a cover, or an expiry). */
  tradeId: string;
  label: string;
  symbol: string;
  /** "short call" and "short put" are options sold to open and bought back. */
  kind: "stock" | "short" | "call" | "put" | "short call" | "short put";
  quantity: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  /** Profit as a fraction of what was paid, e.g. 0.05 for +5%. */
  returnFraction: number;
  /** Milliseconds since 1970, of the oldest buy closed. */
  openedAt: number;
  closedAt: number;
  holdMinutes: number;
  /** Set when the app closed it, such as an option expiring. */
  note?: string;
  /** The setup tagged on the buy it closed (the oldest, if several). */
  setup?: string;
  /** The trader's reason on that buy. */
  entryReason?: string;
  /** The mood tagged on that buy. */
  mood?: string;
  /** How many of the 4 checklist items were ticked on that buy. */
  checklistScore?: number;
  /** The note the trader wrote on the closing trade afterwards. */
  journal?: string;
  /** Mistakes ticked on the closing trade (ids from mistakes.ts). */
  mistakes?: string[];
  /** How it was closed. */
  exit: ExitKind;
  /** Whether a stop loss was set when it closed. */
  hadStop: boolean;
}

export type ExitKind = "stop" | "target" | "limit" | "expired" | "by hand";

export interface TradeGroup {
  name: string;
  trades: number;
  winRate: number;
  pnl: number;
}

export interface TradeStats {
  closed: number;
  wins: number;
  losses: number;
  winRate: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  /** Total won divided by total lost; above 1 means winners outweigh losers. */
  profitFactor: number | null;
  totalPnl: number;
  best: ClosedTrade | null;
  worst: ClosedTrade | null;
  averageHoldWinMinutes: number | null;
  averageHoldLossMinutes: number | null;
  /** Share of closed trades opened and closed on the same market day. */
  dayTradeShare: number | null;
  byKind: TradeGroup[];
  bySymbol: TradeGroup[];
  byTimeOfDay: TradeGroup[];
  bySetup: TradeGroup[];
  byMood: TradeGroup[];
  byChecklist: TradeGroup[];
  /** How many closed trades ended each way. */
  exits: Record<ExitKind, number>;
  /** Share of closed stock trades that had a stop loss set. */
  stopShare: number | null;
  averageLossWithStop: number | null;
  averageLossWithoutStop: number | null;
}

interface Lot {
  /** "buy" for shares or contracts bought, "sell" for shares sold short. */
  side: Trade["side"];
  quantity: number;
  price: number;
  time: number;
  setup?: string;
  reason?: string;
  mood?: string;
  checklist?: string[];
}

function exitKind(trade: Trade): ExitKind {
  if (trade.trigger) return trade.trigger;
  if (trade.note?.startsWith("Expired")) return "expired";
  return "by hand";
}

/** Pairs every closing trade with the opening trades it closed, first in first out. */
export function closedTrades(trades: Trade[]): ClosedTrade[] {
  const lots = new Map<string, Lot[]>();
  const closed: ClosedTrade[] = [];
  // The account keeps trades newest first; replay them oldest first.
  for (const trade of [...trades].reverse()) {
    const key = trade.contract?.contractSymbol ?? trade.symbol;
    const open = lots.get(key) ?? [];
    lots.set(key, open);
    // A trade on the same side as what's open (or with nothing open) opens more.
    if (open.length === 0 || open[0].side === trade.side) {
      open.push({
        side: trade.side,
        quantity: trade.quantity,
        price: trade.price,
        time: trade.time,
        setup: trade.setup,
        reason: trade.reason,
        mood: trade.mood,
        checklist: trade.checklist,
      });
      continue;
    }
    const coveringShort = open[0].side === "sell";
    let remaining = trade.quantity;
    let cost = 0;
    let openedAt = trade.time;
    let firstLot: Lot | undefined;
    while (remaining > 0 && open.length > 0) {
      const lot = open[0];
      const used = Math.min(lot.quantity, remaining);
      if (!firstLot) {
        firstLot = lot;
        openedAt = lot.time;
      }
      cost += used * lot.price;
      lot.quantity -= used;
      remaining -= used;
      if (lot.quantity === 0) open.shift();
    }
    const matched = trade.quantity - remaining;
    if (matched === 0) continue;
    const multiplier = trade.contract ? CONTRACT_SIZE : 1;
    const entryPrice = cost / matched;
    const pnl =
      trade.realizedPnl ??
      (trade.price - entryPrice) *
        matched *
        multiplier *
        (coveringShort ? -1 : 1);
    closed.push({
      tradeId: trade.id,
      label: tradeLabel(trade),
      symbol: trade.symbol,
      kind: trade.contract
        ? coveringShort
          ? (`short ${trade.contract.type}` as const)
          : trade.contract.type
        : coveringShort
          ? "short"
          : "stock",
      quantity: matched,
      entryPrice,
      exitPrice: trade.price,
      pnl,
      returnFraction: cost > 0 ? pnl / (cost * multiplier) : 0,
      openedAt,
      closedAt: trade.time,
      holdMinutes: (trade.time - openedAt) / 60_000,
      ...(trade.note ? { note: trade.note } : {}),
      ...(trade.journal ? { journal: trade.journal } : {}),
      ...(trade.mistakes?.length ? { mistakes: trade.mistakes } : {}),
      ...(firstLot?.setup ? { setup: firstLot.setup } : {}),
      ...(firstLot?.reason ? { entryReason: firstLot.reason } : {}),
      ...(firstLot?.mood ? { mood: firstLot.mood } : {}),
      ...(firstLot?.checklist
        ? { checklistScore: firstLot.checklist.length }
        : {}),
      exit: exitKind(trade),
      hadStop: trade.stopLoss !== undefined,
    });
  }
  return closed;
}

/** Closed trades the trader reviewed (a note or a mistake ticked), newest first. */
export function journalEntries(closed: ClosedTrade[]): ClosedTrade[] {
  return closed
    .filter((trade) => trade.journal || trade.mistakes?.length)
    .sort((a, b) => b.closedAt - a.closedAt);
}

const newYorkTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function newYorkParts(time: number) {
  const parts = Object.fromEntries(
    newYorkTime.formatToParts(time).map((part) => [part.type, part.value]),
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Which part of the New York trading day a time falls in. */
export function sessionOf(time: number): string {
  const { minutes } = newYorkParts(time);
  if (minutes < 9 * 60 + 30) return "Pre-market";
  if (minutes < 11 * 60) return "Open (9:30–11)";
  if (minutes < 14 * 60) return "Midday (11–2)";
  if (minutes < 16 * 60) return "Close (2–4)";
  return "After hours";
}

function group(
  closed: ClosedTrade[],
  nameOf: (trade: ClosedTrade) => string,
): TradeGroup[] {
  const groups = new Map<string, ClosedTrade[]>();
  for (const trade of closed) {
    const name = nameOf(trade);
    groups.set(name, [...(groups.get(name) ?? []), trade]);
  }
  return [...groups.entries()]
    .map(([name, trades]) => ({
      name,
      trades: trades.length,
      winRate: trades.filter((trade) => trade.pnl > 0).length / trades.length,
      pnl: trades.reduce((sum, trade) => sum + trade.pnl, 0),
    }))
    .sort((a, b) => b.pnl - a.pnl);
}

const average = (values: number[]) =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

export function tradeStats(closed: ClosedTrade[]): TradeStats {
  const winners = closed.filter((trade) => trade.pnl > 0);
  const losers = closed.filter((trade) => trade.pnl < 0);
  const totalWon = winners.reduce((sum, trade) => sum + trade.pnl, 0);
  const totalLost = -losers.reduce((sum, trade) => sum + trade.pnl, 0);
  const byPnl = [...closed].sort((a, b) => b.pnl - a.pnl);
  const sameDay = closed.filter(
    (trade) =>
      newYorkParts(trade.openedAt).day === newYorkParts(trade.closedAt).day,
  );
  const kindNames = {
    stock: "Stocks",
    short: "Shorts",
    call: "Calls",
    put: "Puts",
    "short call": "Calls sold",
    "short put": "Puts sold",
  };
  const stocks = closed.filter(
    (trade) => trade.kind === "stock" || trade.kind === "short",
  );
  return {
    closed: closed.length,
    wins: winners.length,
    losses: losers.length,
    winRate: closed.length ? winners.length / closed.length : null,
    averageWin: average(winners.map((trade) => trade.pnl)),
    averageLoss: average(losers.map((trade) => trade.pnl)),
    profitFactor: totalLost > 0 ? totalWon / totalLost : null,
    totalPnl: totalWon - totalLost,
    best: byPnl[0] ?? null,
    worst: byPnl.length ? byPnl[byPnl.length - 1] : null,
    averageHoldWinMinutes: average(winners.map((trade) => trade.holdMinutes)),
    averageHoldLossMinutes: average(losers.map((trade) => trade.holdMinutes)),
    dayTradeShare: closed.length ? sameDay.length / closed.length : null,
    byKind: group(closed, (trade) => kindNames[trade.kind]),
    bySymbol: group(closed, (trade) => trade.symbol),
    byTimeOfDay: group(closed, (trade) => sessionOf(trade.openedAt)),
    bySetup: group(closed, (trade) => trade.setup ?? "No setup tagged"),
    byMood: group(closed, (trade) => trade.mood ?? "No mood tagged"),
    byChecklist: group(closed, (trade) =>
      trade.checklistScore === undefined
        ? "No checklist"
        : trade.checklistScore === 4
          ? "All 4 ticked"
          : `${trade.checklistScore} of 4 ticked`,
    ),
    exits: closed.reduce(
      (counts, trade) => ({ ...counts, [trade.exit]: counts[trade.exit] + 1 }),
      { stop: 0, target: 0, limit: 0, expired: 0, "by hand": 0 },
    ),
    stopShare: stocks.length
      ? stocks.filter((trade) => trade.hadStop).length / stocks.length
      : null,
    averageLossWithStop: average(
      losers.filter((trade) => trade.hadStop).map((trade) => trade.pnl),
    ),
    averageLossWithoutStop: average(
      losers.filter((trade) => !trade.hadStop).map((trade) => trade.pnl),
    ),
  };
}

/** "45s", "12 min", "3.5 hr", or "2.0 days". */
export function formatDuration(minutes: number): string {
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes < 90) return `${Math.round(minutes)} min`;
  if (minutes < 60 * 36) return `${(minutes / 60).toFixed(1)} hr`;
  return `${(minutes / 1440).toFixed(1)} days`;
}

/**
 * "67% (2 of 3)" for the stock and short trades that had a stop, or "—".
 * Options can't carry a stop, so they're left out, and the count shows which
 * trades the share is of.
 */
export function stopShareText(closed: ClosedTrade[]): string {
  const stocks = closed.filter(
    (trade) => trade.kind === "stock" || trade.kind === "short",
  );
  if (stocks.length === 0) return "—";
  const withStop = stocks.filter((trade) => trade.hadStop).length;
  return `${Math.round((withStop / stocks.length) * 100)}% (${withStop} of ${stocks.length})`;
}
