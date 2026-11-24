import { element } from "./dom";
import { formatSignedMoney } from "./format";
import type { ClosedTrade } from "./tradeStats";
import {
  MIN_CELL_TRADES,
  TIME_SLOTS,
  type TimeCell,
  timeGrid,
  WEEKDAYS,
} from "./tradeTimes";

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** "+$420 over 5 trades, 4 wins". */
const cellSummary = (cell: TimeCell) =>
  `${formatSignedMoney(cell.pnl)} over ${plural(cell.trades, "trade")}, ${plural(cell.wins, "win")}`;

/**
 * The Best and worst times to trade card on Analysis: a weekday × time-of-day
 * grid colored by P&L, with totals and the best and worst squares called out.
 */
export function renderTimeGrid(closed: ClosedTrade[]): void {
  const grid = timeGrid(closed);
  const shown = closed.length - grid.weekend;
  const callouts = element("time-grid-callouts");
  const table = element("time-grid");
  const note = element("time-grid-note");
  if (shown === 0) {
    callouts.replaceChildren();
    table.replaceChildren();
    note.textContent =
      "No closed trades yet. Once you've closed a few, this shows which days and times make or lose you money.";
    return;
  }

  const lines: Array<[string, string]> = [];
  if (grid.best) {
    lines.push([
      "up",
      `Best: ${WEEKDAYS[grid.best.day]} ${TIME_SLOTS[grid.best.slot]}, ${cellSummary(grid.best.cell)}`,
    ]);
  }
  if (grid.worst) {
    lines.push([
      "down",
      `Worst: ${WEEKDAYS[grid.worst.day]} ${TIME_SLOTS[grid.worst.slot]}, ${cellSummary(grid.worst.cell)}`,
    ]);
  }
  const bestSlot = grid.bySlot
    .map((cell, slot) => ({ cell, slot }))
    .filter(({ cell }) => cell.trades >= MIN_CELL_TRADES)
    .sort((a, b) => a.cell.pnl - b.cell.pnl);
  if (bestSlot.length >= 2) {
    const low = bestSlot[0];
    const high = bestSlot[bestSlot.length - 1];
    lines.push([
      "",
      `Across all days, ${TIME_SLOTS[high.slot]} has been your best time (${formatSignedMoney(high.cell.pnl)}) and ${TIME_SLOTS[low.slot]} your worst (${formatSignedMoney(low.cell.pnl)}).`,
    ]);
  }
  if (lines.length === 0) {
    lines.push([
      "",
      `No time has ${MIN_CELL_TRADES} or more trades yet, so there's no best or worst. Keep trading and it fills in.`,
    ]);
  }
  callouts.replaceChildren(
    ...lines.map(([tone, text]) => {
      const item = document.createElement("li");
      item.textContent = text;
      if (tone) item.className = tone;
      return item;
    }),
  );

  // Shade each square by its P&L against the biggest one on the grid.
  const biggest = Math.max(
    1,
    ...grid.cells.flat().map((cell) => Math.abs(cell.pnl)),
  );
  const square = (cell: TimeCell, total = false) => {
    const td = document.createElement("td");
    if (cell.trades === 0) {
      td.className = "empty-square";
      td.textContent = "·";
      return td;
    }
    td.className = `${cell.pnl > 0 ? "gain" : cell.pnl < 0 ? "loss" : "even"}${total ? " total" : ""}`;
    if (!total) {
      td.style.setProperty(
        "--strength",
        String(0.15 + 0.6 * (Math.abs(cell.pnl) / biggest)),
      );
    }
    const money = document.createElement("strong");
    money.textContent = formatSignedMoney(cell.pnl).replace(/\.\d\d$/, "");
    const count = document.createElement("small");
    count.textContent = `${cell.trades}×`;
    td.append(money, count);
    td.title = cellSummary(cell);
    return td;
  };

  const head = document.createElement("tr");
  head.append(document.createElement("th"));
  for (const name of [...TIME_SLOTS, "All day"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = name;
    head.append(th);
  }
  const rows = WEEKDAYS.map((name, day) => {
    const tr = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = name.slice(0, 3);
    tr.append(label, ...grid.cells[day].map((cell) => square(cell)));
    tr.append(square(grid.byDay[day], true));
    return tr;
  });
  const totals = document.createElement("tr");
  const totalLabel = document.createElement("th");
  totalLabel.scope = "row";
  totalLabel.textContent = "All";
  totals.append(totalLabel, ...grid.bySlot.map((cell) => square(cell, true)));
  totals.append(document.createElement("td"));
  table.replaceChildren(head, ...rows, totals);

  note.textContent = [
    `Each square is the P&L of trades you opened then; the small number is how many. Best and worst need ${MIN_CELL_TRADES} or more trades, so one lucky trade can't win.`,
    grid.weekend
      ? `${plural(grid.weekend, "trade")} opened on a weekend ${grid.weekend === 1 ? "isn't" : "aren't"} shown.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}
