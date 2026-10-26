import {
  type AreaData,
  ColorType,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  cell,
  element,
  flashPrice,
  type Page,
  repeat,
  setSigned,
} from "../dom";
import { startOfDayValue } from "../equityHistory";
import {
  direction,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from "../format";
import { fetchQuotes } from "../marketApi";
import {
  equity,
  realizedPnl,
  STARTING_CASH,
  unrealizedPnl,
} from "../portfolio";
import { onStoreChange, setQuotes, store } from "../store";

const HOME_POLL_MS = 3000;
const shortTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const INDEXES = [
  { symbol: "^GSPC", label: "S&P 500" },
  { symbol: "^IXIC", label: "Nasdaq" },
  { symbol: "^DJI", label: "Dow" },
  { symbol: "^VIX", label: "VIX (fear)" },
];

/** Chart times are shown as UTC, so shift them to read as the viewer's local time. */
const localSeconds = (ms: number) =>
  (ms / 1000 - new Date(ms).getTimezoneOffset() * 60) as UTCTimestamp;

export function createHomePage(openSymbol: (symbol: string) => void): Page {
  const equityChart = createChart(element("equity-chart"), {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: "transparent" },
      textColor: "#787b86",
    },
    grid: { vertLines: { visible: false }, horzLines: { color: "#2a2e39" } },
    rightPriceScale: { borderVisible: false },
    timeScale: { borderVisible: false, timeVisible: true },
    handleScroll: false,
    handleScale: false,
    localization: { priceFormatter: (price: number) => formatMoney(price) },
  });
  const equitySeries = equityChart.addAreaSeries({
    lineColor: "#2962ff",
    topColor: "rgba(41, 98, 255, 0.35)",
    bottomColor: "rgba(41, 98, 255, 0)",
    lineWidth: 2,
  });
  let chartedSnapshots = -1;
  const shownPrices: Record<string, number> = {};
  let visible = false;
  let stopPolling = () => {};

  async function poll() {
    const symbols = [
      ...Object.keys(store.account.positions),
      ...INDEXES.map((index) => index.symbol),
    ];
    try {
      setQuotes(await fetchQuotes(symbols));
    } catch {
      // The market status in the top bar shows the problem; the next poll retries.
    }
  }

  function renderSummary() {
    const value = equity(store.account, store.prices);
    element("home-equity").textContent = formatMoney(value);
    const dayStart = startOfDayValue(store.history, new Date());
    const today = dayStart === null ? 0 : value - dayStart;
    setSigned(
      "home-today",
      today,
      `${formatSignedMoney(today)} (${formatPercent(dayStart ? today / dayStart : 0)}) today`,
    );
    element("home-today").classList.add("hero-change");
    element("home-cash").textContent = formatMoney(store.account.cash);
    const openPnl = Object.values(store.account.positions).reduce(
      (total, position) =>
        total +
        unrealizedPnl(
          position,
          store.prices[position.symbol] ?? position.averageCost,
        ),
      0,
    );
    setSigned("home-open-pnl", openPnl, formatSignedMoney(openPnl));
    const realized = realizedPnl(store.account);
    setSigned("home-realized-pnl", realized, formatSignedMoney(realized));
    const totalReturn = (value - STARTING_CASH) / STARTING_CASH;
    setSigned("home-return", totalReturn, formatPercent(totalReturn));
  }

  function renderEquityChart() {
    if (store.history.length === chartedSnapshots) return;
    chartedSnapshots = store.history.length;
    const points: AreaData[] = [];
    for (const snapshot of store.history) {
      const time = localSeconds(snapshot.time);
      // Two snapshots in the same second (a trade right after a tick) would break the chart.
      if (points.length && points[points.length - 1].time === time) {
        points[points.length - 1] = { time, value: snapshot.value };
      } else {
        points.push({ time, value: snapshot.value });
      }
    }
    equitySeries.setData(points);
    equityChart.timeScale().fitContent();
    element("equity-empty").hidden = points.length > 1;
  }

  function renderIndexes() {
    element("index-tiles").replaceChildren(
      ...INDEXES.map(({ symbol, label }) => {
        const quote = store.quotes[symbol];
        const tile = document.createElement("div");
        tile.className = "index-tile";
        const name = document.createElement("span");
        name.className = "index-name";
        name.textContent = label;
        const price = document.createElement("span");
        price.className = "index-price";
        const change = document.createElement("span");
        if (quote) {
          price.textContent = quote.price.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });
          const move =
            (quote.price - quote.previousClose) / quote.previousClose;
          change.textContent = formatPercent(move);
          change.className = direction(move);
        } else {
          price.textContent = "—";
        }
        tile.append(name, price, change);
        return tile;
      }),
    );
  }

  function renderPositions() {
    const positions = Object.values(store.account.positions);
    element("home-positions").replaceChildren(
      ...positions.map((position) => {
        const price = store.prices[position.symbol];
        const shown = price ?? position.averageCost;
        const pnl = unrealizedPnl(position, shown);
        const quote = store.quotes[position.symbol];
        const card = document.createElement("button");
        card.type = "button";
        card.className = "position-card";
        card.title = `Open ${position.symbol} on the chart`;
        card.addEventListener("click", () => openSymbol(position.symbol));

        const top = document.createElement("div");
        top.className = "position-top";
        const symbol = document.createElement("strong");
        symbol.textContent = position.symbol;
        const priceText = document.createElement("span");
        priceText.className = "position-price";
        priceText.textContent = price === undefined ? "…" : formatMoney(price);
        top.append(symbol, priceText);

        const detail = document.createElement("div");
        detail.className = "position-detail muted";
        const dayMove = quote
          ? ` · ${formatPercent((quote.price - quote.previousClose) / quote.previousClose)} today`
          : "";
        detail.textContent = `${position.quantity} shares · avg ${formatMoney(position.averageCost)}${dayMove}`;

        const bottom = document.createElement("div");
        bottom.className = "position-top";
        const value = document.createElement("span");
        value.textContent = formatMoney(position.quantity * shown);
        const pnlText = document.createElement("span");
        pnlText.className = direction(pnl);
        pnlText.textContent = `${formatSignedMoney(pnl)} (${formatPercent(pnl / (position.averageCost * position.quantity))})`;
        bottom.append(value, pnlText);

        card.append(top, detail, bottom);
        if (price !== undefined) {
          flashPrice(priceText, shownPrices[position.symbol], price);
          shownPrices[position.symbol] = price;
        }
        return card;
      }),
    );
    element("home-positions-empty").hidden = positions.length > 0;
  }

  function renderRecentTrades() {
    const recent = store.account.trades.slice(0, 6);
    element("home-trades").replaceChildren(
      ...recent.map((trade) => {
        const row = document.createElement("tr");
        row.append(
          cell(shortTimeFormat.format(trade.time), "muted"),
          cell(
            trade.side === "buy" ? "Buy" : "Sell",
            trade.side === "buy" ? "up" : "down",
          ),
          cell(`${trade.quantity} ${trade.symbol}`, "symbol"),
          cell(formatMoney(trade.price)),
        );
        return row;
      }),
    );
    element("home-trades-empty").hidden = recent.length > 0;
  }

  function render() {
    if (!visible) return;
    renderSummary();
    renderEquityChart();
    renderIndexes();
    renderPositions();
    renderRecentTrades();
  }

  onStoreChange(render);

  return {
    show() {
      visible = true;
      chartedSnapshots = -1;
      render();
      stopPolling = repeat(() => void poll(), HOME_POLL_MS);
    },
    hide() {
      visible = false;
      stopPolling();
    },
  };
}
