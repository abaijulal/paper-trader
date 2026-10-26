import "./style.css";
import { createCandleChart } from "./chartView";
import {
  direction,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from "./format";
import { type ChartData, fetchChart, type Timeframe } from "./marketApi";
import {
  type Account,
  equity,
  loadAccount,
  newAccount,
  placeMarketOrder,
  realizedPnl,
  saveAccount,
  type Side,
  STARTING_CASH,
  unrealizedPnl,
} from "./portfolio";

const LIVE_POLL_MS = 2000;
const HOLDINGS_POLL_MS = 15000;
const VIEW_KEY = "paper-view-v1";

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const chart = createCandleChart(element("chart"));
let account: Account = loadAccount(localStorage);
/** The latest known price of every symbol seen, used to value positions. */
const prices: Record<string, number> = {};

const savedView = (() => {
  try {
    return JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") as {
      symbol?: string;
      timeframe?: Timeframe;
    };
  } catch {
    return {};
  }
})();
let symbol = savedView.symbol ?? "AAPL";
let timeframe: Timeframe = savedView.timeframe ?? "1m";
let current: ChartData | null = null;
/** Bumped on every symbol or timeframe change, so a slow reply for the old one is ignored. */
let viewVersion = 0;

// ---------- Live chart ----------

async function loadView(nextSymbol: string, nextTimeframe: Timeframe) {
  const version = ++viewVersion;
  const message = element("chart-message");
  message.textContent = `Loading ${nextSymbol}…`;
  message.hidden = false;
  try {
    const data = await fetchChart(nextSymbol, nextTimeframe);
    if (version !== viewVersion) return;
    if (data.symbol !== symbol) {
      element("order-status").textContent = "";
    }
    symbol = data.symbol;
    timeframe = nextTimeframe;
    localStorage.setItem(VIEW_KEY, JSON.stringify({ symbol, timeframe }));
    element("search-error").hidden = true;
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

async function pollLive() {
  const version = viewVersion;
  try {
    const data = await fetchChart(symbol, timeframe);
    if (version !== viewVersion || data.symbol !== current?.symbol) return;
    chart.update(data.candles);
    applyQuote(data);
  } catch {
    setMarketStatus("Reconnecting…", "warn");
  }
}

/** Keeps prices fresh for positions in other symbols, so account value stays honest. */
async function pollHoldings() {
  const others = Object.keys(account.positions).filter(
    (held) => held !== symbol,
  );
  await Promise.all(
    others.map(async (held) => {
      try {
        prices[held] = (await fetchChart(held, "1D")).price;
      } catch {
        // Keep the last known price; the next poll tries again.
      }
    }),
  );
  renderAccount();
}

function applyQuote(data: ChartData) {
  const previousPrice = current?.symbol === data.symbol ? current.price : null;
  current = data;
  prices[data.symbol] = data.price;

  element("quote-symbol").textContent = data.symbol;
  element("quote-name").textContent = data.name;
  const priceText = element("quote-price");
  priceText.textContent = data.price.toFixed(2);
  if (previousPrice !== null && previousPrice !== data.price) {
    priceText.classList.remove("tick-up", "tick-down");
    void priceText.offsetWidth; // Restarts the flash animation.
    priceText.classList.add(
      data.price > previousPrice ? "tick-up" : "tick-down",
    );
  }
  const change = data.price - data.previousClose;
  const changeText = element("quote-change");
  changeText.textContent = `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(2)} (${formatPercent(change / data.previousClose)})`;
  changeText.className = `quote-change ${direction(change)}`;
  setMarketStatus(
    data.marketOpen ? "Live" : "Market closed",
    data.marketOpen ? "live" : "closed",
  );
  document.title = `${data.symbol} ${data.price.toFixed(2)} · Paper Trader`;
  renderAccount();
}

function setMarketStatus(text: string, state: "live" | "closed" | "warn") {
  const status = element("market-status");
  status.textContent = text;
  status.dataset.state = state;
}

function showSearchError(text: string) {
  const error = element("search-error");
  error.textContent = text;
  error.hidden = false;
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

// ---------- Orders ----------

function orderQuantity(): number {
  return Number(element<HTMLInputElement>("order-quantity").value);
}

function placeOrder(side: Side) {
  const status = element("order-status");
  if (!current) return;
  try {
    const quantity = orderQuantity();
    account = placeMarketOrder(
      account,
      { symbol: current.symbol, side, quantity },
      current.price,
      Date.now(),
    );
    saveAccount(localStorage, account);
    const verb = side === "buy" ? "Bought" : "Sold";
    status.textContent = `${verb} ${quantity} ${current.symbol} at ${formatMoney(current.price)}.`;
    status.className = `order-status ${side === "buy" ? "up" : "down"}`;
  } catch (error) {
    status.textContent = (error as Error).message;
    status.className = "order-status error";
  }
  renderAccount();
}

// ---------- Account, positions, trade log ----------

function cell(text: string, className = ""): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function renderAccount() {
  const held = current ? account.positions[current.symbol] : undefined;

  // Order ticket
  element("order-symbol").textContent = current?.symbol ?? "";
  const quantity = orderQuantity();
  element("order-estimate").textContent =
    current && quantity > 0 ? `≈ ${formatMoney(quantity * current.price)}` : "";
  element("order-holding").textContent = held
    ? `You own ${held.quantity} at ${formatMoney(held.averageCost)} avg.`
    : `Cash available: ${formatMoney(account.cash)}`;
  chart.setCostLine(held ? held.averageCost : null);

  // Totals
  const positions = Object.values(account.positions);
  const openPnl = positions.reduce(
    (total, position) =>
      total +
      unrealizedPnl(position, prices[position.symbol] ?? position.averageCost),
    0,
  );
  const value = equity(account, prices);
  const realized = realizedPnl(account);
  const totalReturn = (value - STARTING_CASH) / STARTING_CASH;
  element("account-equity").textContent = formatMoney(value);
  element("account-cash").textContent = formatMoney(account.cash);
  setSigned("account-open-pnl", openPnl, formatSignedMoney(openPnl));
  setSigned("account-realized-pnl", realized, formatSignedMoney(realized));
  setSigned("account-return", totalReturn, formatPercent(totalReturn));

  // Positions table
  const positionRows = element("positions-rows");
  positionRows.replaceChildren(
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

  // Trade log
  const timeFormat = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
  element("trades-rows").replaceChildren(
    ...account.trades.map((trade) => {
      const row = document.createElement("tr");
      row.append(
        cell(timeFormat.format(trade.time)),
        cell(
          trade.side === "buy" ? "Buy" : "Sell",
          trade.side === "buy" ? "up" : "down",
        ),
        cell(trade.symbol, "symbol"),
        cell(String(trade.quantity)),
        cell(formatMoney(trade.price)),
        cell(formatMoney(trade.quantity * trade.price)),
        trade.realizedPnl === undefined
          ? cell("—", "muted")
          : cell(
              formatSignedMoney(trade.realizedPnl),
              direction(trade.realizedPnl),
            ),
      );
      return row;
    }),
  );
  element("trades-empty").hidden = account.trades.length > 0;
  element("trades-count").textContent = account.trades.length
    ? String(account.trades.length)
    : "";
}

function setSigned(id: string, amount: number, text: string) {
  const target = element(id);
  target.textContent = text;
  target.className = direction(amount);
}

function showTab(tab: "positions" | "trades") {
  element("tab-positions").setAttribute(
    "aria-selected",
    String(tab === "positions"),
  );
  element("tab-trades").setAttribute("aria-selected", String(tab === "trades"));
  element("positions-body").hidden = tab !== "positions";
  element("trades-body").hidden = tab !== "trades";
}

// ---------- Wiring ----------

element("symbol-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = element<HTMLInputElement>("symbol-input");
  const wanted = input.value.trim().toUpperCase();
  if (!wanted) {
    showSearchError("Type a ticker symbol first, like AAPL or TSLA.");
    return;
  }
  input.value = "";
  input.blur();
  void loadView(wanted, timeframe);
});

document
  .querySelectorAll<HTMLButtonElement>("[data-timeframe]")
  .forEach((button) => {
    button.addEventListener(
      "click",
      () => void loadView(symbol, button.dataset.timeframe as Timeframe),
    );
  });

element("buy-button").addEventListener("click", () => placeOrder("buy"));
element("sell-button").addEventListener("click", () => placeOrder("sell"));
element("order-quantity").addEventListener("input", renderAccount);
element("tab-positions").addEventListener("click", () => showTab("positions"));
element("tab-trades").addEventListener("click", () => showTab("trades"));

// Reset needs a second click, so one stray click can't wipe the account.
let resetArmed = false;
element("reset-button").addEventListener("click", () => {
  const button = element("reset-button");
  if (!resetArmed) {
    resetArmed = true;
    button.textContent = "Click again to erase all trades";
    setTimeout(() => {
      resetArmed = false;
      button.textContent = "Reset to $100,000";
    }, 4000);
    return;
  }
  resetArmed = false;
  button.textContent = "Reset to $100,000";
  account = newAccount();
  saveAccount(localStorage, account);
  element("order-status").textContent = "Account reset to $100,000.";
  element("order-status").className = "order-status";
  renderAccount();
});

renderAccount();
renderTimeframes();
void loadView(symbol, timeframe).then(pollHoldings);
setInterval(() => void pollLive(), LIVE_POLL_MS);
setInterval(() => void pollHoldings(), HOLDINGS_POLL_MS);
