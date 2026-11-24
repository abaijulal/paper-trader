import {
  addAnchor,
  clearAnchors,
  loadAnchors,
  MAX_ANCHORS,
  saveAnchors,
} from "./anchoredVwaps";
import type { CandleChart } from "./chartView";
import { element } from "./dom";
import {
  addLevel,
  addTrend,
  emptyDrawings,
  lineCount,
  loadAllDrawings,
  saveAllDrawings,
  type StockDrawings,
  undoLast,
  visibleDrawings,
} from "./drawings";

/**
 * The Lines button on the Trade chart: draw trend lines between two candles,
 * flat support/resistance lines, and anchored VWAPs, saved per stock.
 */
export function createDrawingControls(
  chart: CandleChart,
  /** Stops any other chart tool (the Fib) that is waiting for a click. */
  stopOtherTools: () => void,
) {
  const all = loadAllDrawings(localStorage);
  let anchors = loadAnchors(localStorage);
  let symbol = "";
  let timeframe = "";
  let picking = false;
  const button = element("lines-button");
  const menu = element("lines-menu");
  const setHint = (text: string) => (element("tool-hint").textContent = text);

  const current = (): StockDrawings => all[symbol] ?? emptyDrawings();

  function apply(next: StockDrawings) {
    all[symbol] = next;
    saveAllDrawings(localStorage, all);
    render();
  }

  function render() {
    const shown = visibleDrawings(current(), timeframe);
    chart.setDrawings(shown);
    const vwaps = anchors[symbol] ?? [];
    chart.setAnchoredVwaps(vwaps);
    // Undo works on lines; Delete all also removes the stock's anchored VWAPs.
    const count = lineCount(current());
    const onScreen = shown.length + vwaps.length;
    button.textContent = onScreen ? `Lines (${onScreen})` : "Lines";
    element<HTMLButtonElement>("lines-undo").disabled = count === 0;
    element<HTMLButtonElement>("lines-clear").disabled =
      count === 0 && vwaps.length === 0;
    element("lines-clear").textContent =
      `Delete all on ${symbol || "this stock"}`;
  }

  function showMenu(open: boolean) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  function cancel() {
    if (!picking) return;
    picking = false;
    chart.cancelPick();
    chart.markPrice(null);
    setHint("");
  }

  async function drawTrend() {
    showMenu(false);
    stopOtherTools();
    cancel();
    picking = true;
    setHint("Click the first candle of the trend line. Esc cancels.");
    const first = await chart.pickPoint();
    if (!first || first.time === null) return cancel();
    chart.markPrice(first.price);
    setHint("Now click the second candle.");
    const second = await chart.pickPoint();
    picking = false;
    chart.markPrice(null);
    if (!second || second.time === null) return setHint("");
    if (second.time === first.time) {
      setHint("Pick two different candles for a trend line. Try Lines again.");
      return;
    }
    apply(
      addTrend(current(), {
        timeframe,
        from: { time: first.time, price: first.price },
        to: { time: second.time, price: second.price },
      }),
    );
    setHint(`Trend line drawn on ${symbol}'s ${timeframe} chart.`);
  }

  async function drawLevel() {
    showMenu(false);
    stopOtherTools();
    cancel();
    picking = true;
    setHint(
      "Click a price for a flat support or resistance line. Esc cancels.",
    );
    const point = await chart.pickPoint();
    picking = false;
    if (!point) return setHint("");
    apply(addLevel(current(), Math.round(point.price * 100) / 100));
    setHint(
      `Flat line at ${point.price.toFixed(2)}. It shows on every candle size.`,
    );
  }

  async function drawAnchor() {
    showMenu(false);
    stopOtherTools();
    cancel();
    picking = true;
    setHint(
      "Click the candle to start the anchored VWAP from, like a big news day. Esc cancels.",
    );
    const point = await chart.pickPoint();
    picking = false;
    if (!point || point.time === null) return setHint("");
    const before = (anchors[symbol] ?? []).length;
    anchors = addAnchor(anchors, symbol, point.time);
    saveAnchors(localStorage, anchors);
    render();
    setHint(
      before >= MAX_ANCHORS
        ? `Anchored VWAP added; the oldest of ${symbol}'s ${MAX_ANCHORS} was replaced.`
        : "Anchored VWAP drawn: the average price paid since that candle.",
    );
  }

  button.addEventListener("click", () => showMenu(menu.hidden));
  element("lines-avwap").addEventListener("click", () => void drawAnchor());
  element("lines-trend").addEventListener("click", () => void drawTrend());
  element("lines-level").addEventListener("click", () => void drawLevel());
  element("lines-undo").addEventListener("click", () => {
    apply(undoLast(current()));
    showMenu(false);
    setHint("Last line removed.");
  });
  element("lines-clear").addEventListener("click", () => {
    anchors = clearAnchors(anchors, symbol);
    saveAnchors(localStorage, anchors);
    apply(emptyDrawings());
    showMenu(false);
    setHint(`All lines and anchored VWAPs on ${symbol} deleted.`);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      cancel();
      showMenu(false);
    }
  });
  document.addEventListener("click", (event) => {
    const target = event.target as Node;
    if (!menu.hidden && !menu.contains(target) && !button.contains(target)) {
      showMenu(false);
    }
  });

  return {
    /** Shows the saved lines for the stock and candle size now on the chart. */
    load(nextSymbol: string, nextTimeframe: string) {
      cancel();
      symbol = nextSymbol;
      timeframe = nextTimeframe;
      render();
    },
    cancel,
  };
}
