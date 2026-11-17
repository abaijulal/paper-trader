import { mistakeName } from "./mistakes";
import { sideLabel, type Trade, tradeLabel, tradeTotal } from "./portfolio";
import { type ClosedTrade, formatDuration } from "./tradeStats";

type Cell = string | number | undefined | null;

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (starting with
 * = + - @) gets a leading apostrophe, so a note like "=HYPERLINK(...)" stays
 * text. Numbers are written plainly so sheets can add them up.
 */
export function csvCell(value: Cell): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "";
  }
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A whole CSV file: a header row, then one row per record, with Windows line endings Excel expects. */
export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows]
    .map((row) => row.map((value) => csvCell(value)).join(","))
    .join("\r\n");
}

const newYork = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** "2026-11-16 15:04:05", New York time, which sorts and reads well in a sheet. */
export function newYorkTimestamp(time: number): string {
  return newYork.format(time).replace(",", "");
}

const mistakesText = (ids?: string[]) =>
  (ids ?? []).map(mistakeName).join("; ");

/** Every trade, oldest first: what a broker's activity export looks like. */
export function tradesCsv(trades: Trade[]): string {
  return toCsv(
    [
      "Time (New York)",
      "Action",
      "Symbol",
      "Instrument",
      "Quantity",
      "Price",
      "Total",
      "Realized P&L",
      "Stop",
      "Target",
      "Setup",
      "Mood",
      "Reason",
      "Filled by",
      "Note",
      "Mistakes",
    ],
    [...trades]
      .reverse()
      .map((trade) => [
        newYorkTimestamp(trade.time),
        sideLabel(trade),
        trade.symbol,
        trade.contract ? tradeLabel(trade) : "Stock",
        trade.quantity,
        trade.price,
        tradeTotal(trade),
        trade.realizedPnl,
        trade.stopLoss,
        trade.takeProfit,
        trade.setup,
        trade.mood,
        trade.reason,
        trade.note ?? trade.trigger,
        trade.journal,
        mistakesText(trade.mistakes),
      ]),
  );
}

const KIND_NAMES: Record<ClosedTrade["kind"], string> = {
  stock: "Stock",
  short: "Short",
  call: "Call",
  put: "Put",
  "short call": "Call sold",
  "short put": "Put sold",
};

/** One row per closed trade, oldest first: entry, exit, result, and your review. */
export function closedTradesCsv(closed: ClosedTrade[]): string {
  return toCsv(
    [
      "Opened (New York)",
      "Closed (New York)",
      "Held",
      "Trade",
      "Kind",
      "Quantity",
      "Entry",
      "Exit",
      "P&L",
      "Return %",
      "Exit by",
      "Had stop",
      "Setup",
      "Mood",
      "Why",
      "Note",
      "Mistakes",
    ],
    [...closed]
      .sort((a, b) => a.closedAt - b.closedAt)
      .map((trade) => [
        newYorkTimestamp(trade.openedAt),
        newYorkTimestamp(trade.closedAt),
        formatDuration(trade.holdMinutes),
        trade.label,
        KIND_NAMES[trade.kind],
        trade.quantity,
        trade.entryPrice,
        trade.exitPrice,
        trade.pnl,
        trade.returnFraction * 100,
        trade.exit,
        trade.hadStop ? "Yes" : "No",
        trade.setup,
        trade.mood,
        trade.entryReason,
        trade.journal,
        mistakesText(trade.mistakes),
      ]),
  );
}

/** "paper-trader-trades-2026-11-16.csv" for today in New York. */
export function exportFileName(kind: string, time: number): string {
  return `paper-trader-${kind}-${newYorkTimestamp(time).slice(0, 10)}.csv`;
}
