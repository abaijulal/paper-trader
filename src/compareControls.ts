import type { CandleChart } from "./chartView";
import {
  addComparison,
  COMPARE_COLORS,
  loadComparisons,
  percentMove,
  saveComparisons,
} from "./compare";
import { element } from "./dom";
import { direction, formatPercent } from "./format";
import { type Candle, fetchChart, type Timeframe } from "./marketApi";

/** Compare stocks are refreshed this often while the Trade page is open. */
const REFRESH_MS = 30_000;

/**
 * The Compare button on the Trade chart: up to three other stocks drawn as
 * lines over the main one, with the axis in % change.
 */
export function createCompareControls(chart: CandleChart) {
  let list = loadComparisons(localStorage);
  let main = "";
  let timeframe: Timeframe = "1m";
  let paused = false;
  let stopRefresh = () => {};
  /** Bumped on every reload, so a slow reply for an old chart is ignored. */
  let version = 0;
  const data = new Map<string, Candle[]>();
  const button = element("compare-button");
  const menu = element("compare-menu");
  const help = element("compare-help");

  function showMenu(open: boolean) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open) element<HTMLInputElement>("compare-input").focus();
  }

  function draw() {
    const shown = paused
      ? []
      : list
          .filter((symbol) => data.has(symbol))
          .map((symbol, index) => ({
            symbol,
            color:
              COMPARE_COLORS[list.indexOf(symbol)] ?? COMPARE_COLORS[index],
            candles: data.get(symbol)!,
          }));
    chart.setComparisons(shown);
    button.textContent = list.length ? `Compare (${list.length})` : "Compare";
    button.setAttribute("aria-pressed", String(list.length > 0));

    element("compare-chips").replaceChildren(
      ...list.map((symbol, index) => {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.style.borderColor = COMPARE_COLORS[index];
        chip.textContent = symbol;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Stop comparing ${symbol}`);
        remove.addEventListener("click", () => {
          list = list.filter((item) => item !== symbol);
          saveComparisons(localStorage, list);
          data.delete(symbol);
          draw();
        });
        chip.append(remove);
        return chip;
      }),
    );

    const legend = element("compare-legend");
    legend.hidden = shown.length === 0;
    const mainMove = percentMove(chart.candles());
    const entries = [
      { symbol: main, color: "#d1d4dc", move: mainMove },
      ...shown.map((item) => ({
        symbol: item.symbol,
        color: item.color,
        move: percentMove(item.candles),
      })),
    ];
    legend.replaceChildren(
      ...entries.map((entry) => {
        const item = document.createElement("li");
        const swatch = document.createElement("span");
        swatch.className = "swatch";
        swatch.style.background = entry.color;
        const name = document.createElement("span");
        name.textContent = entry.symbol;
        const move = document.createElement("strong");
        move.textContent =
          entry.move === null ? "—" : formatPercent(entry.move);
        move.className = entry.move === null ? "" : direction(entry.move);
        item.append(swatch, name, move);
        return item;
      }),
    );
  }

  async function fetchAll() {
    const mine = ++version;
    const results = await Promise.all(
      list.map((symbol) =>
        fetchChart(symbol, timeframe)
          .then((chart) => [symbol, chart.candles] as const)
          .catch(() => [symbol, null] as const),
      ),
    );
    if (mine !== version) return;
    const failed: string[] = [];
    for (const [symbol, candles] of results) {
      if (candles) data.set(symbol, candles);
      else failed.push(symbol);
    }
    help.textContent = failed.length
      ? `Couldn't load ${failed.join(", ")}. Check the ticker.`
      : "Up to 3. The price axis shows % change from the left edge of the chart.";
    draw();
  }

  element("compare-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = element<HTMLInputElement>("compare-input");
    const result = addComparison(list, input.value, main);
    if (typeof result === "string") {
      help.textContent = result;
      return;
    }
    list = result;
    saveComparisons(localStorage, list);
    input.value = "";
    help.textContent = "Loading…";
    void fetchAll();
  });
  button.addEventListener("click", () => showMenu(menu.hidden));
  document.addEventListener("click", (event) => {
    const target = event.target as Node;
    if (!menu.hidden && !menu.contains(target) && !button.contains(target)) {
      showMenu(false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") showMenu(false);
  });

  return {
    /** Loads the compare stocks for the chart's stock and candle size. */
    load(nextMain: string, nextTimeframe: Timeframe) {
      main = nextMain;
      timeframe = nextTimeframe;
      data.clear();
      draw();
      if (list.length) void fetchAll();
    },
    /** Hides the lines (during bar replay, whose dates don't match). */
    pause(hidden: boolean) {
      paused = hidden;
      draw();
    },
    start() {
      stopRefresh();
      // load() already fetched once, so the first refresh waits a full period.
      const timer = setInterval(() => {
        if (list.length && !paused) void fetchAll();
      }, REFRESH_MS);
      stopRefresh = () => clearInterval(timer);
    },
    stop() {
      stopRefresh();
    },
  };
}
