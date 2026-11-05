import { cell, element } from "./dom";
import { direction, formatMoney, formatPercent } from "./format";
import { fetchChart } from "./marketApi";
import {
  SCREEN_FILTERS,
  SCREENER_STOCKS,
  screen,
  type SortKey,
  sortStocks,
  toggleFilter,
} from "./screener";
import { scanSymbol, type Snapshot } from "./signals";
import { watchlist } from "./watchlist";

/** Reuse a scan for this long before checking prices again. */
const FRESH_MS = 5 * 60_000;
/** Charts fetched at once, to stay gentle on the price server. */
const BATCH = 8;
const FILTERS_KEY = "paper-screener-filters-v1";

const COLUMNS: { key: SortKey; label: string; title?: string }[] = [
  { key: "symbol", label: "Stock" },
  { key: "price", label: "Price" },
  { key: "change", label: "Today" },
  { key: "rsi", label: "RSI" },
  {
    key: "versus50",
    label: "vs 50-day",
    title: "Distance from the 50-day average",
  },
  {
    key: "versus200",
    label: "vs 200-day",
    title: "Distance from the 200-day average",
  },
  {
    key: "volumeRatio",
    label: "Volume",
    title: "Today's volume compared with normal",
  },
  {
    key: "fromHigh",
    label: "From 52w high",
    title: "Distance below the 52-week high",
  },
];

function loadFilters(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(FILTERS_KEY) ?? "[]",
    );
    return Array.isArray(saved)
      ? saved.filter((id) => SCREEN_FILTERS.some((filter) => filter.id === id))
      : [];
  } catch {
    return [];
  }
}

/** The Screener view on Ideas: filter popular stocks by chart conditions. */
export function createScreenerPanel(openSymbol: (symbol: string) => void) {
  let chosen = loadFilters();
  let stocks: Snapshot[] = [];
  let scannedAt = 0;
  let loading = false;
  let failed: string[] = [];
  let sortKey: SortKey = "change";
  let descending = true;
  const count = element("screener-count");

  function renderFilters() {
    element("screener-filters").replaceChildren(
      ...SCREEN_FILTERS.map((filter) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "mood-chip";
        chip.textContent = filter.label;
        chip.setAttribute("aria-pressed", String(chosen.includes(filter.id)));
        chip.addEventListener("click", () => {
          chosen = toggleFilter(chosen, filter.id);
          try {
            localStorage.setItem(FILTERS_KEY, JSON.stringify(chosen));
          } catch {
            // The filters last until the page closes.
          }
          render();
        });
        return chip;
      }),
    );
  }

  function renderHead() {
    element("screener-head").replaceChildren(
      ...COLUMNS.map((column) => {
        const th = document.createElement("th");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "screener-sort";
        const arrow = column.key === sortKey ? (descending ? " ▼" : " ▲") : "";
        button.textContent = column.label + arrow;
        if (column.title) button.title = column.title;
        if (column.key === sortKey) {
          th.setAttribute("aria-sort", descending ? "descending" : "ascending");
        }
        button.addEventListener("click", () => {
          // A new column starts with the biggest first; clicking again flips it.
          descending =
            column.key === sortKey ? !descending : column.key !== "symbol";
          sortKey = column.key;
          render();
        });
        th.append(button);
        return th;
      }),
    );
  }

  const percentCell = (value: number | null) =>
    value === null
      ? cell("—", "muted")
      : cell(formatPercent(value), direction(value));

  function render() {
    renderFilters();
    renderHead();
    const matches = sortStocks(screen(stocks, chosen), sortKey, descending);
    element("screener-rows").replaceChildren(
      ...matches.map((stock) => {
        const row = document.createElement("tr");
        row.className = "screener-row";
        row.tabIndex = 0;
        row.title = `Open ${stock.symbol}'s chart`;
        const open = () => openSymbol(stock.symbol);
        row.addEventListener("click", open);
        row.addEventListener("keydown", (event) => {
          if (event.key === "Enter") open();
        });
        row.append(
          cell(stock.symbol, "symbol"),
          cell(formatMoney(stock.price)),
          percentCell(stock.change),
          cell(
            stock.rsi === null ? "—" : stock.rsi.toFixed(0),
            stock.rsi === null
              ? "muted"
              : stock.rsi < 30
                ? "up"
                : stock.rsi > 70
                  ? "down"
                  : "",
          ),
          percentCell(stock.versus50),
          percentCell(stock.versus200),
          cell(
            stock.volumeRatio === null
              ? "—"
              : `${stock.volumeRatio.toFixed(1)}×`,
          ),
          percentCell(stock.fromHigh),
        );
        return row;
      }),
    );
    const empty = element("screener-empty");
    empty.hidden = loading || matches.length > 0;
    empty.textContent =
      stocks.length === 0
        ? "Couldn't load any stocks. Check your connection and press Rescan."
        : "No stocks match all of these right now. Try unticking one.";
    if (!loading) {
      count.textContent =
        `${matches.length} of ${stocks.length} stocks match` +
        (chosen.length ? "." : " (no filters ticked, so all are shown).") +
        (failed.length ? ` Couldn't load ${failed.join(", ")}.` : "");
    }
  }

  async function scan() {
    if (loading) return;
    loading = true;
    const symbols = [...new Set([...SCREENER_STOCKS, ...watchlist.symbols])];
    const found: Snapshot[] = [];
    failed = [];
    for (let i = 0; i < symbols.length; i += BATCH) {
      count.textContent = `Checking ${Math.min(i + BATCH, symbols.length)} of ${symbols.length} stocks…`;
      const batch = await Promise.all(
        symbols.slice(i, i + BATCH).map(async (symbol) => {
          try {
            const chart = await fetchChart(symbol, "1D");
            if (chart.candles.length < 30)
              throw new Error("too little history");
            return scanSymbol(chart.symbol, chart.candles).snapshot;
          } catch {
            failed.push(symbol);
            return null;
          }
        }),
      );
      found.push(...batch.filter((item): item is Snapshot => item !== null));
    }
    stocks = found;
    scannedAt = Date.now();
    loading = false;
    render();
  }

  return {
    show() {
      render();
      if (Date.now() - scannedAt > FRESH_MS) void scan();
    },
    rescan() {
      scannedAt = 0;
      void scan();
    },
  };
}
