import { gateChartTools } from "../chartGate";
import { createCandleStyleControls } from "../candleStyleControls";
import { createCandleChart } from "../chartView";
import { createCompareControls } from "../compareControls";
import { createMiniCharts } from "../miniCharts";
import { createDrawingControls } from "../drawingControls";
import { createFibControls } from "../fibControls";
import { createIndicatorControls } from "../indicatorControls";
import { createReplayControls } from "../replayControls";
import { createOrderTicket } from "../orderTicket";
import {
  cell,
  element,
  flashPrice,
  type Page,
  repeat,
  setSigned,
} from "../dom";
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
  closePosition,
  equity,
  openPnl,
  type Position,
  trailText,
  unrealizedPnl,
} from "../portfolio";
import { onStoreChange, setAccount, setQuotes, store } from "../store";
import { createWatchlistPanel } from "../watchlistPanel";
import { createAlertsPanel } from "../alertsPanel";
import { createNewsPanel } from "../newsPanel";
import { createShortcutControls } from "../shortcutControls";
import { createStockInfoPanel } from "../stockInfoPanel";
import { createStockNoteControls } from "../stockNoteControls";
import { createTrendStrip } from "../trendStrip";
import { loadEarningsMoves } from "../expectedMoveLoader";

const LIVE_POLL_MS = 2000;
const HOLDINGS_POLL_MS = 10000;
const VIEW_KEY = "paper-view-v1";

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
  const chart = gateChartTools(createCandleChart(element("chart")));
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
  const fib = createFibControls(chart);
  const lines = createDrawingControls(chart, () => fib.cancel());
  const compare = createCompareControls(chart);
  const minis = createMiniCharts((next) => void loadView(next, timeframe));
  const ticket = createOrderTicket(chart, () => current);
  const indicators = createIndicatorControls(chart);
  createCandleStyleControls(chart);
  const replay = createReplayControls(chart, {
    symbol: () => symbol,
    onEnter() {
      element("page-trade").classList.add("replaying");
      // Today's lines would stretch a past day's chart, so hide them during replay.
      chart.setDrawings([]);
      compare.pause(true);
    },
    onExit(reload) {
      element("page-trade").classList.remove("replaying");
      compare.pause(false);
      ticket.attachLineDrag();
      if (reload) void loadView(symbol, timeframe);
    },
    onRender: () => indicators.refreshLegend(),
  });

  createShortcutControls(() => replay.isActive());
  const alertsPanel = createAlertsPanel(chart, () => symbol);
  const news = createNewsPanel(() => symbol);
  const about = createStockInfoPanel(() => symbol);
  const note = createStockNoteControls(() => symbol);
  const trend = createTrendStrip(() => symbol);
  note.render();
  const watch = createWatchlistPanel({
    open: (next) => void loadView(next, timeframe),
    currentSymbol: () => symbol,
    alert: (next) => alertsPanel.prepare(next),
  });

  // ---------- Quick actions on a position ----------

  /** The Close button waiting for its second click, so one stray click can't trade. */
  let armedClose: string | null = null;

  function showPositionStatus(text: string, tone = "") {
    const status = element("positions-status");
    status.textContent = text;
    status.className = `order-status ${tone}`;
  }

  /** Opens the stock on the chart with its share count filled in on the ticket. */
  async function openPosition(position: Position, editPlan: boolean) {
    await loadView(position.symbol, timeframe);
    const held = store.account.positions[position.symbol];
    if (!held || current?.symbol !== position.symbol) return;
    element<HTMLInputElement>("order-quantity").value = String(
      Math.abs(held.quantity),
    );
    ticket.render();
    if (editPlan) {
      element("exit-plan-card").scrollIntoView({ block: "nearest" });
      element<HTMLInputElement>("plan-stop").focus();
    }
  }

  function closeAtMarket(position: Position, portion: "all" | "half") {
    const key = `${portion}:${position.symbol}`;
    if (armedClose !== key) {
      armedClose = key;
      showPositionStatus("");
      render();
      setTimeout(() => {
        if (armedClose === key) {
          armedClose = null;
          render();
        }
      }, 4000);
      return;
    }
    armedClose = null;
    const price = store.prices[position.symbol];
    try {
      if (!price)
        throw new Error("No live price yet. Wait a moment and try again.");
      const before = Math.abs(position.quantity);
      const account = closePosition(
        store.account,
        position.symbol,
        portion,
        price,
        Date.now(),
      );
      const trade = account.trades[0];
      setAccount(account);
      const left = before - trade.quantity;
      showPositionStatus(
        `${trade.side === "sell" ? "Sold" : "Bought back"} ${trade.quantity} ${position.symbol} at ${formatMoney(price)} (${formatSignedMoney(trade.realizedPnl ?? 0)}).` +
          (left > 0 ? ` ${left} left.` : " Position closed."),
        direction(trade.realizedPnl ?? 0),
      );
    } catch (error) {
      showPositionStatus((error as Error).message, "error");
      render();
    }
  }

  function actionButton(
    label: string,
    title: string,
    onClick: () => void,
    armed = false,
  ) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = armed ? "ghost-button armed" : "ghost-button";
    button.textContent = label;
    button.title = title;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    return button;
  }

  function positionActions(position: Position) {
    const long = position.quantity > 0;
    const verb = long ? "Sell" : "Buy back";
    const actions = document.createElement("div");
    actions.className = "position-actions";
    const allArmed = armedClose === `all:${position.symbol}`;
    const halfArmed = armedClose === `half:${position.symbol}`;
    actions.append(
      actionButton(
        "Edit",
        `Change the stop and target, or the shares, for ${position.symbol}`,
        () => void openPosition(position, true),
      ),
      actionButton(
        halfArmed ? "Confirm ½" : "Close ½",
        `${verb} half of your ${position.symbol} at the market price`,
        () => closeAtMarket(position, "half"),
        halfArmed,
      ),
      actionButton(
        allArmed ? "Confirm" : "Close",
        `${verb} all ${Math.abs(position.quantity)} ${position.symbol} at the market price`,
        () => closeAtMarket(position, "all"),
        allArmed,
      ),
    );
    const td = document.createElement("td");
    td.append(actions);
    return td;
  }

  const planCell = (price: number | undefined, tone: string) =>
    price === undefined ? cell("—", "muted") : cell(formatMoney(price), tone);

  // ---------- Chart ----------

  async function loadView(nextSymbol: string, nextTimeframe: Timeframe) {
    // Searching or picking a candle size during replay goes back to live.
    replay.exit(false);
    const version = ++viewVersion;
    const message = element("chart-message");
    message.textContent = `Loading ${nextSymbol}…`;
    message.hidden = false;
    try {
      const data = await fetchChart(nextSymbol, nextTimeframe);
      if (version !== viewVersion) return;
      const newSymbol = data.symbol !== current?.symbol;
      if (newSymbol) fib.loadSymbol(data.symbol);
      symbol = data.symbol;
      timeframe = nextTimeframe;
      localStorage.setItem(VIEW_KEY, JSON.stringify({ symbol, timeframe }));
      showSearchError(null);
      chart.show(data.candles);
      lines.load(data.symbol, nextTimeframe);
      compare.load(data.symbol, nextTimeframe);
      message.hidden = data.candles.length > 0;
      message.textContent = "No trades in this period yet.";
      applyQuote(data);
      if (newSymbol) {
        note.render();
        ticket.symbolChanged();
        watch.render();
        alertsPanel.render();
        news.refresh();
        about.refresh();
        trend.refresh();
        chart.setEarningsMoves([]);
        const flagged = data.symbol;
        void loadEarningsMoves(flagged).then((found) => {
          if (symbol === flagged) chart.setEarningsMoves(found?.moves ?? []);
        });
      }
    } catch (error) {
      if (version !== viewVersion) return;
      showSearchError(`${nextSymbol}: ${(error as Error).message}`);
      message.hidden = current !== null;
      message.textContent = "Couldn't load the chart.";
    }
    renderTimeframes();
  }

  async function pollChart() {
    if (!current || replay.isActive()) return;
    const version = viewVersion;
    try {
      const data = await fetchChart(symbol, timeframe);
      // Replay may have started while this was loading; today's candles would
      // land on the replayed day and the indicators would read live prices.
      if (
        version !== viewVersion ||
        data.symbol !== current?.symbol ||
        replay.isActive()
      )
        return;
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
    indicators.refreshLegend();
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

  // ---------- Account panel and positions ----------

  function render() {
    if (!visible || replay.isActive()) return;
    const { account, prices } = store;
    const held = current ? account.positions[current.symbol] : undefined;

    element("order-symbol").textContent = current?.symbol ?? "";
    ticket.render();
    chart.setCostLine(held ? held.averageCost : null);

    const positions = Object.values(account.positions);
    const open = openPnl(account, prices);
    element("account-equity").textContent = formatMoney(
      equity(account, prices),
    );
    element("account-cash").textContent = formatMoney(account.cash);
    setSigned("account-open-pnl", open, formatSignedMoney(open));

    element("positions-rows").replaceChildren(
      ...positions.map((position) => {
        const price = prices[position.symbol] ?? position.averageCost;
        const pnl = unrealizedPnl(position, price);
        const row = document.createElement("tr");
        row.className = "clickable";
        row.title = `Show ${position.symbol} on the chart with your shares filled in`;
        row.addEventListener("click", () => void openPosition(position, false));
        row.append(
          cell(position.symbol, "symbol"),
          cell(
            position.quantity > 0
              ? String(position.quantity)
              : `${position.quantity} (short)`,
            position.quantity > 0 ? "" : "down",
          ),
          cell(formatMoney(position.averageCost)),
          cell(formatMoney(price)),
          cell(formatMoney(position.quantity * price)),
          position.trail && position.stopLoss !== undefined
            ? cell(
                `${formatMoney(position.stopLoss)} · trails ${trailText(position.trail)}`,
                "down",
              )
            : planCell(position.stopLoss, "down"),
          planCell(position.takeProfit, "up"),
          cell(
            `${formatSignedMoney(pnl)} (${formatPercent(pnl / (position.averageCost * Math.abs(position.quantity)))})`,
            direction(pnl),
          ),
          positionActions(position),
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
  onStoreChange(render);
  onStoreChange(alertsPanel.render);
  alertsPanel.render();
  renderTimeframes();

  return {
    show() {
      visible = true;
      document.title = current
        ? `${current.symbol} ${current.price.toFixed(2)} · Paper Trader`
        : "Paper Trader";
      // Skip if openSymbol already started loading a chart (search from another page).
      if (!current && viewVersion === 0) void loadView(symbol, timeframe);
      render();
      const stopChart = repeat(() => void pollChart(), LIVE_POLL_MS);
      const stopHoldings = repeat(() => void pollHoldings(), HOLDINGS_POLL_MS);
      watch.start();
      compare.start();
      minis.start();
      trend.start();
      stopPolling = () => {
        stopChart();
        stopHoldings();
        watch.stop();
        minis.stop();
        compare.stop();
        trend.stop();
      };
    },
    hide() {
      visible = false;
      replay.pause();
      fib.cancel();
      lines.cancel();
      stopPolling();
      document.title = "Paper Trader";
    },
    openSymbol(next: string) {
      void loadView(next, timeframe);
    },
  };
}
