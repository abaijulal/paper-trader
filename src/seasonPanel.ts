import { element } from "./dom";
import { direction, formatPercent } from "./format";
import { type Candle, fetchChart } from "./marketApi";
import {
  bestAndWorst,
  MONTHS,
  monthStats,
  type PeriodStat,
  weekdayStats,
} from "./seasonality";

const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** A green or red tint, stronger for bigger moves (±3% is full strength). */
function tint(move: number | null, full = 0.03): string {
  if (move === null || move === 0) return "";
  const strength = Math.min(1, Math.abs(move) / full);
  const color = move > 0 ? "38, 166, 154" : "239, 83, 80";
  return `rgba(${color}, ${(0.12 + strength * 0.45).toFixed(2)})`;
}

/** The Seasonality view on Ideas: how a stock usually does by month and weekday. */
export function createSeasonPanel() {
  const cache = new Map<string, Candle[]>();
  const status = element("season-status");
  let shownSymbol = "";

  function renderMonths(stats: PeriodStat[], thisMonth: number) {
    element("season-months").replaceChildren(
      ...stats.map((item, index) => {
        const tile = document.createElement("div");
        tile.className = "season-month";
        if (index === thisMonth) tile.classList.add("now");
        tile.style.background = tint(item.average);
        const name = document.createElement("span");
        name.className = "season-label";
        name.textContent = item.label;
        const move = document.createElement("strong");
        move.textContent =
          item.average === null ? "—" : formatPercent(item.average);
        const years = document.createElement("span");
        years.className = "season-years";
        years.textContent = item.count
          ? `up ${item.up} of ${item.count}`
          : "no data";
        tile.append(name, move, years);
        tile.title = item.count
          ? `${MONTH_NAMES[index]}: averaged ${formatPercent(item.average ?? 0)}, up in ${item.up} of the last ${item.count} years`
          : `${MONTH_NAMES[index]}: no data`;
        return tile;
      }),
    );
  }

  function renderWeekdays(stats: PeriodStat[]) {
    const biggest = Math.max(
      0.0001,
      ...stats.map((item) => Math.abs(item.average ?? 0)),
    );
    element("season-weekdays").replaceChildren(
      ...stats.map((item) => {
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.className = "season-label";
        name.textContent = item.label;
        // Bars grow left (down) or right (up) from the middle line.
        const track = document.createElement("span");
        track.className = "season-track";
        const bar = document.createElement("span");
        const average = item.average ?? 0;
        bar.className = `season-bar ${average >= 0 ? "up" : "down"}`;
        bar.style.width = `${(Math.abs(average) / biggest) * 50}%`;
        track.append(bar);
        const value = document.createElement("span");
        value.className = `season-value ${direction(average * 100)}`;
        value.textContent = item.count
          ? `${formatPercent(average)} · up ${Math.round((item.up / item.count) * 100)}% of days`
          : "—";
        row.append(name, track, value);
        return row;
      }),
    );
  }

  async function show(rawSymbol: string) {
    const symbol = rawSymbol.trim().toUpperCase();
    if (!TICKER.test(symbol)) {
      status.textContent = "Type a ticker symbol, like SPY or AAPL.";
      return;
    }
    status.textContent = `Looking back 10 years of ${symbol}…`;
    try {
      const candles =
        cache.get(symbol) ?? (await fetchChart(symbol, "10Y")).candles;
      cache.set(symbol, candles);
      const today = new Date().toISOString().slice(0, 10);
      const months = monthStats(candles, today);
      const weekdays = weekdayStats(candles);
      const thisMonth = new Date().getMonth();
      const years = Math.max(...months.map((item) => item.count));
      element("season-result").hidden = false;
      element("season-title").textContent =
        `${symbol} by month, over the last ${years} years`;
      renderMonths(months, thisMonth);
      renderWeekdays(weekdays);
      const extremes = bestAndWorst(months);
      const now = months[thisMonth];
      element("season-summary").textContent = extremes
        ? `Best month: ${MONTH_NAMES[MONTHS.indexOf(extremes.best.label)]} (${formatPercent(extremes.best.average!)} on average, up ${extremes.best.up} of ${extremes.best.count} years). Worst: ${MONTH_NAMES[MONTHS.indexOf(extremes.worst.label)]} (${formatPercent(extremes.worst.average!)}).` +
          (now.count
            ? ` ${MONTH_NAMES[thisMonth]}, this month, has been up ${now.up} of the last ${now.count} years.`
            : "")
        : "Not enough history to tell.";
      shownSymbol = symbol;
      status.textContent = "";
    } catch (error) {
      status.textContent = `Couldn't load ${symbol}: ${(error as Error).message}`;
    }
  }

  element("season-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void show(element<HTMLInputElement>("season-symbol").value);
  });

  return {
    /** Shows SPY the first time the view opens. */
    open() {
      if (!shownSymbol)
        void show(element<HTMLInputElement>("season-symbol").value);
    },
  };
}
