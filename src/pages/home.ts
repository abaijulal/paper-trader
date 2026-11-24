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
import { heldGreeks, refreshHeldOptions } from "../optionMarks";
import { greeksLine, portfolioGreeks } from "../portfolioGreeks";
import { createScenarioPanel } from "../scenarioPanel";
import {
  CONTRACT_SIZE,
  contractLabel,
  equity,
  openPnl,
  optionUnrealizedPnl,
  realizedPnl,
  STARTING_CASH,
  sideLabel,
  tradeLabel,
  unrealizedPnl,
} from "../portfolio";
import { onStoreChange, setQuotes, store } from "../store";
import { createDailyPlanCard } from "../dailyPlanCard";
import { createEconomicCard } from "../economicCard";
import { createHomeLayoutControls } from "../homeLayoutControls";
import { createDailyRecapCard } from "../dailyRecapCard";
import { createChallengeCard } from "../challengeCard";
import { createGoalsCard } from "../goalsCard";
import { createWeeklyReviewCard } from "../weeklyReviewCard";
import { createEarningsCard } from "../earningsCard";
import { createCorrelationCard } from "../correlationCard";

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

const OPTIONS_POLL_MS = 10000;

export function createHomePage(
  openSymbol: (symbol: string) => void,
  openOptions: (symbol: string) => void,
  openReport: (weekStart: string) => void,
): Page {
  const weeklyReview = createWeeklyReviewCard(openReport);
  const dailyRecap = createDailyRecapCard();
  const goals = createGoalsCard();
  const challenge = createChallengeCard();
  const dailyPlan = createDailyPlanCard();
  const scenarioPanel = createScenarioPanel(element("home-scenario"));
  const economic = createEconomicCard();
  createHomeLayoutControls();
  const earnings = createEarningsCard(openSymbol);
  const correlation = createCorrelationCard(openSymbol);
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
    const open = openPnl(store.account, store.prices);
    setSigned("home-open-pnl", open, formatSignedMoney(open));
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

  interface HoldingCard {
    key: string;
    title: string;
    detail: string;
    /** Live price (stock) or mark (option), if known yet. */
    price: number | undefined;
    value: number;
    pnl: number;
    cost: number;
    open: () => void;
  }

  function holdingCards(): HoldingCard[] {
    const stocks = Object.values(store.account.positions).map((position) => {
      const price = store.prices[position.symbol];
      const quote = store.quotes[position.symbol];
      const dayMove = quote
        ? ` · ${formatPercent((quote.price - quote.previousClose) / quote.previousClose)} today`
        : "";
      return {
        key: position.symbol,
        title: position.symbol,
        detail: `${position.quantity > 0 ? `${position.quantity} shares` : `Short ${-position.quantity} shares`} · avg ${formatMoney(position.averageCost)}${dayMove}`,
        price,
        value: position.quantity * (price ?? position.averageCost),
        pnl: unrealizedPnl(position, price ?? position.averageCost),
        cost: Math.abs(position.quantity) * position.averageCost,
        open: () => openSymbol(position.symbol),
      };
    });
    const options = Object.values(store.account.options).map((position) => {
      const mark = store.prices[position.contractSymbol];
      const count = Math.abs(position.quantity);
      const contracts = count === 1 ? "contract" : "contracts";
      return {
        key: position.contractSymbol,
        title: contractLabel(position.underlying, position),
        detail:
          position.quantity > 0
            ? `${count} ${contracts} · paid ${formatMoney(position.averageCost)}`
            : `Sold ${count} ${contracts} · received ${formatMoney(position.averageCost)}`,
        price: mark,
        value:
          position.quantity * CONTRACT_SIZE * (mark ?? position.averageCost),
        pnl: optionUnrealizedPnl(position, mark ?? position.averageCost),
        cost: count * CONTRACT_SIZE * position.averageCost,
        open: () => openOptions(position.underlying),
      };
    });
    return [...stocks, ...options];
  }

  function renderPositions() {
    const line = greeksLine(portfolioGreeks(store.account, heldGreeks));
    element("home-greeks").hidden = line === "";
    element("home-greeks").textContent = line;
    scenarioPanel.render();
    const cards = holdingCards();
    element("home-positions").replaceChildren(
      ...cards.map((holding) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "position-card";
        card.title = `Open ${holding.title}`;
        card.addEventListener("click", holding.open);

        const top = document.createElement("div");
        top.className = "position-top";
        const title = document.createElement("strong");
        title.textContent = holding.title;
        const priceText = document.createElement("span");
        priceText.className = "position-price";
        priceText.textContent =
          holding.price === undefined ? "…" : formatMoney(holding.price);
        top.append(title, priceText);

        const detail = document.createElement("div");
        detail.className = "position-detail muted";
        detail.textContent = holding.detail;

        const bottom = document.createElement("div");
        bottom.className = "position-top";
        const value = document.createElement("span");
        value.textContent = formatMoney(holding.value);
        const pnlText = document.createElement("span");
        pnlText.className = direction(holding.pnl);
        pnlText.textContent = `${formatSignedMoney(holding.pnl)} (${formatPercent(holding.pnl / holding.cost)})`;
        bottom.append(value, pnlText);

        card.append(top, detail, bottom);
        if (holding.price !== undefined) {
          flashPrice(priceText, shownPrices[holding.key], holding.price);
          shownPrices[holding.key] = holding.price;
        }
        return card;
      }),
    );
    element("home-positions-empty").hidden = cards.length > 0;
  }

  function renderRecentTrades() {
    const recent = store.account.trades.slice(0, 6);
    element("home-trades").replaceChildren(
      ...recent.map((trade) => {
        const row = document.createElement("tr");
        row.append(
          cell(shortTimeFormat.format(trade.time), "muted"),
          cell(sideLabel(trade), trade.side === "buy" ? "up" : "down"),
          cell(`${trade.quantity} ${tradeLabel(trade)}`, "symbol"),
          cell(formatMoney(trade.price)),
        );
        return row;
      }),
    );
    element("home-trades-empty").hidden = recent.length > 0;
  }

  function render() {
    if (!visible) return;
    weeklyReview.render();
    dailyRecap.render();
    goals.render();
    challenge.render();
    dailyPlan.render();
    economic.render();
    renderSummary();
    renderEquityChart();
    renderIndexes();
    renderPositions();
    renderRecentTrades();
    correlation.refresh();
  }

  onStoreChange(render);

  return {
    show() {
      visible = true;
      chartedSnapshots = -1;
      correlation.reset();
      render();
      earnings.refresh();
      const stopQuotes = repeat(() => void poll(), HOME_POLL_MS);
      const stopOptions = repeat(
        () => void refreshHeldOptions(),
        OPTIONS_POLL_MS,
      );
      stopPolling = () => {
        stopQuotes();
        stopOptions();
      };
    },
    hide() {
      visible = false;
      stopPolling();
    },
  };
}
