import { type CandleChart, createCandleChart } from "./chartView";
import { element } from "./dom";
import { direction, formatPercent } from "./format";
import { fetchChart, type Timeframe } from "./marketApi";
import { tierLocked, UNLOCKS_EVENT } from "./unlocks";

export type Layout = 1 | 2 | 4;

/** One extra chart's stock and candle size. */
export interface MiniSetting {
  symbol: string;
  timeframe: Timeframe;
}

const LAYOUT_KEY = "paper-chart-layout-v1";
const MINIS_KEY = "paper-mini-charts-v1";
const REFRESH_MS = 10_000;
const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "1D"];
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;
export const DEFAULT_MINIS: MiniSetting[] = [
  { symbol: "SPY", timeframe: "5m" },
  { symbol: "QQQ", timeframe: "5m" },
  { symbol: "AAPL", timeframe: "1D" },
];

/** Saved layout and extra charts, falling back to defaults for anything missing or broken. */
export function loadChartSetup(storage: Pick<Storage, "getItem">): {
  layout: Layout;
  minis: MiniSetting[];
} {
  let layout: Layout = 1;
  let minis = DEFAULT_MINIS.map((mini) => ({ ...mini }));
  try {
    const savedLayout = Number(storage.getItem(LAYOUT_KEY));
    if (savedLayout === 2 || savedLayout === 4) layout = savedLayout;
    const saved: unknown = JSON.parse(storage.getItem(MINIS_KEY) ?? "null");
    if (Array.isArray(saved)) {
      minis = DEFAULT_MINIS.map((fallback, index) => {
        const item = saved[index] as Partial<MiniSetting> | undefined;
        return item &&
          typeof item.symbol === "string" &&
          TICKER.test(item.symbol) &&
          TIMEFRAMES.includes(item.timeframe as Timeframe)
          ? { symbol: item.symbol, timeframe: item.timeframe as Timeframe }
          : { ...fallback };
      });
    }
  } catch {
    // Use the defaults.
  }
  return { layout, minis };
}

/** How many extra charts a layout shows next to the main one. */
export const extraCharts = (layout: Layout) => layout - 1;

interface Cell {
  root: HTMLElement;
  chart: CandleChart;
  input: HTMLInputElement;
  select: HTMLSelectElement;
  quote: HTMLElement;
  message: HTMLElement;
  /** Bumped on every load, so a slow reply for an old stock is ignored. */
  version: number;
}

/**
 * The 1 / 2 / 4 chart layout on Trade. The main chart keeps every tool and
 * the order ticket; the extra charts are plain candles with a "Trade this"
 * button that loads their stock into the main chart.
 */
export function createMiniCharts(openInMain: (symbol: string) => void) {
  const setup = loadChartSetup(localStorage);
  let layout = setup.layout;
  const minis = setup.minis;
  const area = element("chart-area");
  const cells: Cell[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;

  function save() {
    try {
      localStorage.setItem(LAYOUT_KEY, String(layout));
      localStorage.setItem(MINIS_KEY, JSON.stringify(minis));
    } catch {
      // The layout lasts until the page closes.
    }
  }

  async function load(index: number, refit: boolean) {
    const cell = cells[index];
    const { symbol, timeframe } = minis[index];
    const mine = ++cell.version;
    if (refit) {
      cell.message.hidden = false;
      cell.message.textContent = `Loading ${symbol}…`;
    }
    try {
      const data = await fetchChart(symbol, timeframe);
      if (mine !== cell.version) return;
      if (refit) cell.chart.show(data.candles);
      else cell.chart.update(data.candles);
      cell.message.hidden = data.candles.length > 0;
      cell.message.textContent = "No candles yet.";
      const change = data.price / data.previousClose - 1;
      cell.quote.replaceChildren();
      const price = document.createElement("strong");
      price.textContent = data.price.toFixed(2);
      const move = document.createElement("span");
      move.className = direction(change);
      move.textContent = ` ${formatPercent(change)}`;
      cell.quote.append(price, move);
      cell.quote.title = data.name;
    } catch (error) {
      if (mine !== cell.version) return;
      cell.message.hidden = false;
      cell.message.textContent = `Couldn't load ${symbol}: ${(error as Error).message}`;
    }
  }

  function makeCell(index: number): Cell {
    const root = document.createElement("div");
    root.className = "mini-chart";
    const head = document.createElement("div");
    head.className = "mini-head";
    const form = document.createElement("form");
    form.autocomplete = "off";
    const input = document.createElement("input");
    input.className = "quantity-input";
    input.maxLength = 12;
    input.spellcheck = false;
    input.value = minis[index].symbol;
    input.setAttribute("aria-label", `Stock for chart ${index + 2}`);
    form.append(input);
    const select = document.createElement("select");
    select.className = "quantity-input";
    select.setAttribute("aria-label", `Candle size for chart ${index + 2}`);
    select.append(...TIMEFRAMES.map((frame) => new Option(frame, frame)));
    select.value = minis[index].timeframe;
    const quote = document.createElement("span");
    quote.className = "mini-quote";
    const trade = document.createElement("button");
    trade.type = "button";
    trade.className = "text-link";
    trade.textContent = "Trade this";
    trade.title = "Open this stock in the main chart, with the order ticket";
    head.append(form, select, quote, trade);
    const body = document.createElement("div");
    body.className = "mini-body";
    const message = document.createElement("p");
    message.className = "mini-message";
    root.append(head, body, message);
    area.append(root);
    const cell: Cell = {
      root,
      chart: createCandleChart(body),
      input,
      select,
      quote,
      message,
      version: 0,
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const symbol = input.value.trim().toUpperCase();
      if (!TICKER.test(symbol)) {
        message.hidden = false;
        message.textContent = "Type a ticker symbol, like AMD.";
        return;
      }
      input.value = symbol;
      minis[index].symbol = symbol;
      save();
      void load(index, true);
    });
    // Leaving the box counts as pressing Enter, if the ticker changed.
    input.addEventListener("change", () => form.requestSubmit());
    select.addEventListener("change", () => {
      minis[index].timeframe = select.value as Timeframe;
      save();
      void load(index, true);
    });
    trade.addEventListener("click", () => openInMain(minis[index].symbol));
    return cell;
  }

  function render() {
    // Beginner shows one chart until level 4; the saved layout is kept.
    const shown: Layout = tierLocked(4) ? 1 : layout;
    area.className = `chart-area layout-${shown}`;
    document
      .querySelectorAll<HTMLButtonElement>("[data-layout]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(Number(button.dataset.layout) === layout),
        ),
      );
    const wanted = extraCharts(shown);
    // Charts are made the first time they're needed, then just hidden.
    while (cells.length < wanted) {
      cells.push(makeCell(cells.length));
      void load(cells.length - 1, true);
    }
    cells.forEach((cell, index) => {
      cell.root.hidden = index >= wanted;
    });
  }

  function refresh() {
    cells.forEach((cell, index) => {
      if (!cell.root.hidden) void load(index, false);
    });
  }

  // Only while Trade is open (start() runs render itself).
  window.addEventListener(UNLOCKS_EVENT, () => {
    if (timer) render();
  });

  document
    .querySelectorAll<HTMLButtonElement>("[data-layout]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        layout = Number(button.dataset.layout) as Layout;
        save();
        render();
      }),
    );

  return {
    start() {
      render();
      if (timer) clearInterval(timer);
      timer = setInterval(refresh, REFRESH_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
