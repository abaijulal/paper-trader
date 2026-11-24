import type { ClosedTrade } from "./tradeStats";

/** Time-of-day columns, in New York time. */
export const TIME_SLOTS = [
  "Pre-market",
  "9:30–10",
  "10–11",
  "11–12",
  "12–1",
  "1–2",
  "2–3",
  "3–4",
  "After hours",
] as const;

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
] as const;

/** A best or worst square needs at least this many trades, so one lucky trade can't win. */
export const MIN_CELL_TRADES = 2;

export interface TimeCell {
  trades: number;
  wins: number;
  pnl: number;
}

export interface TimeGrid {
  /** cells[day][slot], Monday first. */
  cells: TimeCell[][];
  byDay: TimeCell[];
  bySlot: TimeCell[];
  best: { day: number; slot: number; cell: TimeCell } | null;
  worst: { day: number; slot: number; cell: TimeCell } | null;
  /** Trades opened on a Saturday or Sunday (New York time), left off the grid. */
  weekend: number;
}

const newYork = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const DAY_INDEX: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
};

/** The weekday (0 = Monday, null on weekends) and minutes after midnight in New York. */
export function newYorkSlot(time: number): {
  day: number | null;
  slot: number;
} {
  const parts = Object.fromEntries(
    newYork.formatToParts(time).map((part) => [part.type, part.value]),
  );
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return { day: DAY_INDEX[parts.weekday] ?? null, slot: slotOf(minutes) };
}

/** The column for minutes after midnight: pre-market, the half hour after the open, each hour, after hours. */
export function slotOf(minutes: number): number {
  if (minutes < 9 * 60 + 30) return 0;
  if (minutes < 10 * 60) return 1;
  if (minutes >= 16 * 60) return TIME_SLOTS.length - 1;
  return 2 + Math.floor((minutes - 10 * 60) / 60);
}

const empty = (): TimeCell => ({ trades: 0, wins: 0, pnl: 0 });
const add = (cell: TimeCell, trade: ClosedTrade) => {
  cell.trades += 1;
  cell.pnl += trade.pnl;
  if (trade.pnl > 0) cell.wins += 1;
};

/**
 * Closed trades sorted into a weekday × time-of-day grid by when they were
 * opened, with each day's and time's totals and the best and worst squares
 * (at least MIN_CELL_TRADES trades; best must be up and worst down).
 */
export function timeGrid(closed: ClosedTrade[]): TimeGrid {
  const cells = WEEKDAYS.map(() => TIME_SLOTS.map(empty));
  const byDay = WEEKDAYS.map(empty);
  const bySlot = TIME_SLOTS.map(empty);
  let weekend = 0;
  for (const trade of closed) {
    const { day, slot } = newYorkSlot(trade.openedAt);
    if (day === null) {
      weekend++;
      continue;
    }
    add(cells[day][slot], trade);
    add(byDay[day], trade);
    add(bySlot[slot], trade);
  }
  let best: TimeGrid["best"] = null;
  let worst: TimeGrid["worst"] = null;
  cells.forEach((row, day) =>
    row.forEach((cell, slot) => {
      if (cell.trades < MIN_CELL_TRADES) return;
      if (cell.pnl > 0 && (!best || cell.pnl > best.cell.pnl)) {
        best = { day, slot, cell };
      }
      if (cell.pnl < 0 && (!worst || cell.pnl < worst.cell.pnl)) {
        worst = { day, slot, cell };
      }
    }),
  );
  return { cells, byDay, bySlot, best, worst, weekend };
}
