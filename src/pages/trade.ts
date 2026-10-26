import { createCandleChart } from "../chartView";
import {
  cell,
  element,
  flashPrice,
  type Page,
  repeat,
  setSigned,
} from "../dom";
import { type FibLevel, fibonacciLevels } from "../fibonacci";
import {
  direction,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from "../format";
import {
  type ChartData,
  fetchChart,
  fetchQuotes,
  type Timeframe,
} from "../marketApi";
import {
  equity,
  placeMarketOrder,
  type Side,
  unrealizedPnl,
} from "../portfolio";
import { onStoreChange, setAccount, setQuotes, store } from "../store";

const LIVE_POLL_MS = 2000;
const HOLDINGS_POLL_MS = 10000;
const VIEW_KEY = "paper-view-v1";
const FIB_KEY = "paper-fib-v1";

function readSaved<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export interface TradePage extends Page {
  /** Shows `symbol` on the chart (and reports a bad ticker under the search box). */
  openSymbol(symbol: string): void;
}

export function createTradePage(
  showSearchError: (message: string | null) => void,
): TradePage {
  const chart = createCandleChart(element("chart"));
  const savedView = readSaved<{ symbol?: string; timeframe?: Timeframe }>(
    VIEW_KEY,
    {},
  );
  let symbol = savedView.symbol ?? "AAPL";
  let timeframe: Timeframe = savedView.timeframe ?? "1m";
  let current: ChartData | null = null;
  /** Bumped on every symbol or timeframe change, so a slow reply for the old one is ignored. */
  let viewVersion = 0;
  let visible = false;
  let stopPolling = () => {};
  const fibBySymbol = readSaved<Record<string, FibLevel[]>>(FIB_KEY, {});
  let drawingFib = false;

  // ---------- Chart ----------

  async function loadView(nextSymbol: string, nextTimeframe: Timeframe) {
    const version = ++viewVersion;
    const message = element("chart-message");
    message.textContent = `Loading ${nextSymbol}…`;
    message.hidden = false;
    try {
      const data = await fetchChart(nextSymbol, nextTimeframe);
      if (version !== viewVersion) return;
      if (data.symbol !== current?.symbol) {
        element("order-status").textContent = "";
        cancelFib();
        chart.setFibLevels(fibBySymbol[data.symbol] ?? null);
      }
      symbol = data.symbol;
      timeframe = nextTimeframe;
      renderFibClear();
      localStorage.setItem(VIEW_KEY, JSON.stringify({ symbol, timeframe }));
      showSearchError(null);
      chart.show(data.candles);
      message.hidden = data.candles.length > 0;
      message.textContent = "No trades in this period yet.";
      applyQuote(data);
    } catch (error) {
      if (version !== viewVersion) return;
      showSearchError(`${nextSymbol}: ${(error as Error).message}`);
      message.hidden = current !== null;
      message.textContent = "Couldn't load the chart.";
    }
    renderTimeframes();
  }

  async function pollChart() {
    if (!current) return;
    const version = viewVersion;
    try {
      const data = await fetchChart(symbol, timeframe);
      if (version !== viewVersion || data.symbol !== current?.symbol) return;
      chart.update(data.candles);
      applyQuote(data);
    } catch {
      element("market-status").textContent = "Reconnecting…";
      element("market-status").dataset.state = "warn";
    }
  }

  /** Keeps prices fresh for positions in other symbols, so account value stays honest. */
  async function pollHoldings() {
    const others = Object.keys(store.account.positions).filter(
      (held) => held !== symbol,
    );
    if (others.length === 0) return;
    try {
      setQuotes(await fetchQuotes(others));
    } catch {
      // Keep the last known prices; the next poll tries again.
    }
  }

  function applyQuote(data: ChartData) {
    const previous =
      current?.symbol === data.symbol ? current.price : undefined;
    current = data;
    const { candles: _candles, ...quote } = data;
    element("quote-symbol").textContent = data.symbol;
    element("quote-name").textContent = data.name;
    const priceText = element("quote-price");
    priceText.textContent = data.price.toFixed(2);
    flashPrice(priceText, previous, data.price);
    const change = data.price - data.previousClose;
    const changeText = element("quote-change");
    changeText.textContent = `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(2)} (${formatPercent(change / data.previousClose)})`;
    changeText.className = `quote-change ${direction(change)}`;
    document.title = `${data.symbol} ${data.price.toFixed(2)} · Paper Trader`;
    setQuotes([quote]);
  }

  function renderTimeframes() {
    document
      .querySelectorAll<HTMLButtonElement>("[data-timeframe]")
      .forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.timeframe === timeframe),
        );
      });
  }

  // ---------- Fibonacci retracement ----------

  function setHint(text: string) {
    element("tool-hint").textContent = text;
  }

  function cancelFib() {
    if (!drawingFib) return;
    drawingFib = false;
    chart.cancelPick();
    chart.markPrice(null);
    element("fib-button").setAttribute("aria-pressed", "false");
    setHint("");
  }

  async function drawFib() {
    if (drawingFib) {
      cancelFib();
      return;
    }
    drawingFib = true;
    element("fib-button").setAttribute("aria-pressed", "true");
    setHint(
      "Click where the move started (the swing low for an uptrend). Esc cancels.",
    );
    const start = await chart.pickPrice();
    if (start === null) return;
    chart.markPrice(start);
    setHint("Now click where the move ended (the swing high for an uptrend).");
    const end = await chart.pickPrice();
    if (end === null) return;
    drawingFib = false;
    chart.markPrice(null);
    element("fib-button").setAttribute("aria-pressed", "false");
    const levels = fibonacciLevels(start, end);
    chart.setFibLevels(levels);
    fibBySymbol[symbol] = levels;
    localStorage.setItem(FIB_KEY, JSON.stringify(fibBySymbol));
    setHint(
      `Fib drawn from ${start.toFixed(2)} to ${end.toFixed(2)}. Pullbacks often pause near 38.2%, 50%, and 61.8%.`,
    );
    renderFibClear();
  }

  function clearFib() {
    delete fibBySymbol[symbol];
    localStorage.setItem(FIB_KEY, JSON.stringify(fibBySymbol));
    chart.setFibLevels(null);
    setHint("");
    renderFibClear();
  }

  function renderFibClear() {
    element("fib-clear").hidden = !fibBySymbol[symbol];
  }

  // ---------- Orders ----------

  function orderQuantity(): number {
    return Number(element<HTMLInputElement>("order-quantity").value);
  }

  function placeOrder(side: Side) {
    const status = element("order-status");
    if (!current) return;
    try {
      const quantity = orderQuantity();
      setAccount(
        placeMarketOrder(
          store.account,
          { symbol: current.symbol, side, quantity },
          current.price,
          Date.now(),
        ),
      );
      const verb = side === "buy" ? "Bought" : "Sold";
      status.textContent = `${verb} ${quantity} ${current.symbol} at ${formatMoney(current.price)}.`;
      status.className = `order-status ${side === "buy" ? "up" : "down"}`;
    } catch (error) {
      status.textContent = (error as Error).message;
      status.className = "order-status error";
    }
  }

  // ---------- Account panel and positions ----------

  function render() {
    if (!visible) return;
    const { account, prices } = store;
    const held = current ? account.positions[current.symbol] : undefined;

    element("order-symbol").textContent = current?.symbol ?? "";
    const quantity = orderQuantity();
    element("order-estimate").textContent =
      current && quantity > 0
        ? `≈ ${formatMoney(quantity * current.price)}`
        : "";
    element("order-holding").textContent = held
      ? `You own ${held.quantity} at ${formatMoney(held.averageCost)} avg.`
      : `Cash available: ${formatMoney(account.cash)}`;
    chart.setCostLine(held ? held.averageCost : null);

    const positions = Object.values(account.positions);
    const openPnl = positions.reduce(
      (total, position) =>
        total +
        unrealizedPnl(
          position,
          prices[position.symbol] ?? position.averageCost,
        ),
      0,
    );
    element("account-equity").textContent = formatMoney(
      equity(account, prices),
    );
    element("account-cash").textContent = formatMoney(account.cash);
    setSigned("account-open-pnl", openPnl, formatSignedMoney(openPnl));

    element("positions-rows").replaceChildren(
      ...positions.map((position) => {
        const price = prices[position.symbol] ?? position.averageCost;
        const pnl = unrealizedPnl(position, price);
        const row = document.createElement("tr");
        row.className = "clickable";
        row.title = `Show ${position.symbol} on the chart`;
        row.addEventListener(
          "click",
          () => void loadView(position.symbol, timeframe),
        );
        row.append(
          cell(position.symbol, "symbol"),
          cell(String(position.quantity)),
          cell(formatMoney(position.averageCost)),
          cell(formatMoney(price)),
          cell(formatMoney(position.quantity * price)),
          cell(
            `${formatSignedMoney(pnl)} (${formatPercent(pnl / (position.averageCost * position.quantity))})`,
            direction(pnl),
          ),
        );
        return row;
      }),
    );
    element("positions-empty").hidden = positions.length > 0;
    element("positions-count").textContent = positions.length
      ? String(positions.length)
      : "";
  }

  // ---------- Wiring ----------

  document
    .querySelectorAll<HTMLButtonElement>("[data-timeframe]")
    .forEach((button) => {
      button.addEventListener(
        "click",
        () => void loadView(symbol, button.dataset.timeframe as Timeframe),
      );
    });
  element("zoom-in").addEventListener("click", () => chart.zoomIn());
  element("zoom-out").addEventListener("click", () => chart.zoomOut());
  element("zoom-fit").addEventListener("click", () => chart.fit());
  element("fib-button").addEventListener("click", () => void drawFib());
  element("fib-clear").addEventListener("click", clearFib);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cancelFib();
  });
  element("buy-button").addEventListener("click", () => placeOrder("buy"));
  element("sell-button").addEventListener("click", () => placeOrder("sell"));
  element("order-quantity").addEventListener("input", render);
  onStoreChange(render);
  renderTimeframes();

  return {
    show() {
      visible = true;
      document.title = current
        ? `${current.symbol} ${current.price.toFixed(2)} · Paper Trader`
        : "Paper Trader";
      if (!current) void loadView(symbol, timeframe);
      render();
      renderFibClear();
      const stopChart = repeat(() => void pollChart(), LIVE_POLL_MS);
      const stopHoldings = repeat(() => void pollHoldings(), HOLDINGS_POLL_MS);
      stopPolling = () => {
        stopChart();
        stopHoldings();
      };
    },
    hide() {
      visible = false;
      cancelFib();
      stopPolling();
      document.title = "Paper Trader";
    },
    openSymbol(next: string) {
      void loadView(next, timeframe);
    },
  };
}
