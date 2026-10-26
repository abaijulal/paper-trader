import { cell, element, type Page } from "../dom";
import { direction, formatMoney, formatPercent } from "../format";
import { fetchChart } from "../marketApi";
import { type Idea, scanSymbol, type Snapshot } from "../signals";
import { store } from "../store";

const WATCHLIST_KEY = "paper-watchlist-v1";
const DEFAULT_WATCHLIST = [
  "AAPL",
  "MSFT",
  "NVDA",
  "TSLA",
  "AMZN",
  "META",
  "GOOGL",
  "AMD",
  "SPY",
  "QQQ",
];
const MAX_WATCHLIST = 25;
/** Rescan when the page opens if the last scan is older than this. */
const STALE_MS = 5 * 60_000;
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

function loadWatchlist(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(WATCHLIST_KEY) ?? "null");
    return Array.isArray(saved) ? saved : [...DEFAULT_WATCHLIST];
  } catch {
    return [...DEFAULT_WATCHLIST];
  }
}

const LEAN_LABELS = { bullish: "Bullish", bearish: "Bearish", watch: "Watch" };

export function createIdeasPage(
  openSymbol: (symbol: string) => void,
  openOptions: (symbol: string) => void,
): Page {
  let watchlist = loadWatchlist();
  let snapshots: Snapshot[] = [];
  let ideas: Idea[] = [];
  let lastScan = 0;
  let scanning = false;
  const status = element("scan-status");

  /** The watchlist plus any stock the account holds. */
  function symbolsToScan(): string[] {
    const held = [
      ...Object.keys(store.account.positions),
      ...Object.values(store.account.options).map(
        (option) => option.underlying,
      ),
    ];
    return [...new Set([...watchlist, ...held])];
  }

  function saveWatchlist() {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
  }

  async function scan() {
    if (scanning) return;
    scanning = true;
    const symbols = symbolsToScan();
    status.className = "status scan-status";
    status.textContent = `Scanning ${symbols.length} stocks…`;
    element<HTMLButtonElement>("rescan-button").disabled = true;
    const failed: string[] = [];
    const results = await Promise.all(
      symbols.map(async (symbol) => {
        try {
          const chart = await fetchChart(symbol, "1D");
          // A year of daily candles is needed for the 200-day average.
          if (chart.candles.length < 30) throw new Error("Too little history");
          return scanSymbol(chart.symbol, chart.candles);
        } catch {
          failed.push(symbol);
          return null;
        }
      }),
    );
    const found = results.filter(
      (result): result is ReturnType<typeof scanSymbol> => result !== null,
    );
    snapshots = found.map((result) => result.snapshot);
    ideas = found
      .flatMap((result) => result.ideas)
      .sort((a, b) => b.strength - a.strength);
    lastScan = Date.now();
    scanning = false;
    element<HTMLButtonElement>("rescan-button").disabled = false;
    const time = new Date(lastScan).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    status.textContent =
      `${ideas.length} signal${ideas.length === 1 ? "" : "s"} across ${found.length} stocks · scanned at ${time}` +
      (failed.length ? ` · couldn't load ${failed.join(", ")}` : "");
    if (found.length === 0) {
      status.textContent =
        "Couldn't load any market data. Check your connection and press Rescan.";
      status.className = "status scan-status error";
    }
    render();
  }

  function renderWatchlist() {
    element("watchlist-chips").replaceChildren(
      ...watchlist.map((symbol) => {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = symbol;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove ${symbol}`);
        remove.addEventListener("click", () => {
          watchlist = watchlist.filter((item) => item !== symbol);
          saveWatchlist();
          snapshots = snapshots.filter(
            (snapshot) => snapshot.symbol !== symbol,
          );
          ideas = ideas.filter((idea) => idea.symbol !== symbol);
          render();
        });
        chip.append(remove);
        return chip;
      }),
    );
  }

  function ideaCard(idea: Idea): HTMLElement {
    const card = document.createElement("article");
    card.className = `idea-card lean-${idea.lean}`;
    const top = document.createElement("div");
    top.className = "idea-top";
    const lean = document.createElement("span");
    lean.className = "lean";
    lean.textContent = LEAN_LABELS[idea.lean];
    const title = document.createElement("h3");
    title.textContent = idea.title;
    top.append(lean);
    const detail = document.createElement("p");
    detail.textContent = idea.detail;
    const risk = document.createElement("p");
    risk.className = "idea-risk";
    risk.textContent = `What could go wrong: ${idea.risk}`;
    const actions = document.createElement("div");
    actions.className = "idea-actions";
    const chart = document.createElement("button");
    chart.type = "button";
    chart.className = "ghost-button";
    chart.textContent = "Open chart";
    chart.addEventListener("click", () => openSymbol(idea.symbol));
    const options = document.createElement("button");
    options.type = "button";
    options.className = "ghost-button";
    options.textContent = "Options";
    options.addEventListener("click", () => openOptions(idea.symbol));
    actions.append(chart, options);
    card.append(top, title, detail, risk, actions);
    return card;
  }

  function signedPercent(value: number | null): HTMLTableCellElement {
    return value === null
      ? cell("—", "muted")
      : cell(formatPercent(value), direction(value));
  }

  function renderSignals() {
    element("idea-grid").replaceChildren(...ideas.map(ideaCard));
    if (!scanning && lastScan && ideas.length === 0) {
      const none = document.createElement("p");
      none.className = "empty card";
      none.textContent =
        "No strong signals on your watchlist right now. That's normal on quiet days; add more tickers or check back later.";
      element("idea-grid").replaceChildren(none);
    }
    element("signal-rows").replaceChildren(
      ...snapshots.map((snapshot) => {
        const row = document.createElement("tr");
        row.className = "clickable";
        row.title = `Open ${snapshot.symbol} on the chart`;
        row.addEventListener("click", () => openSymbol(snapshot.symbol));
        const rsiValue = snapshot.rsi;
        row.append(
          cell(snapshot.symbol, "symbol"),
          cell(formatMoney(snapshot.price)),
          signedPercent(snapshot.change),
          cell(
            rsiValue === null ? "—" : rsiValue.toFixed(0),
            rsiValue === null
              ? "muted"
              : rsiValue < 30
                ? "up"
                : rsiValue > 70
                  ? "down"
                  : "",
          ),
          signedPercent(snapshot.versus50),
          signedPercent(snapshot.versus200),
          snapshot.macdRising === null
            ? cell("—", "muted")
            : cell(
                snapshot.macdRising ? "Rising" : "Falling",
                snapshot.macdRising ? "up" : "down",
              ),
          signedPercent(snapshot.fromHigh),
        );
        return row;
      }),
    );
  }

  function render() {
    renderWatchlist();
    renderSignals();
  }

  element("watchlist-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = element<HTMLInputElement>("watchlist-input");
    const symbol = input.value.trim().toUpperCase();
    const message = element("watchlist-status");
    if (!TICKER.test(symbol)) {
      message.textContent = "Type a ticker symbol, like NFLX.";
      return;
    }
    if (watchlist.includes(symbol)) {
      message.textContent = `${symbol} is already on your watchlist.`;
      return;
    }
    if (watchlist.length >= MAX_WATCHLIST) {
      message.textContent = `The watchlist holds up to ${MAX_WATCHLIST} tickers. Remove one first.`;
      return;
    }
    watchlist = [...watchlist, symbol];
    saveWatchlist();
    input.value = "";
    message.textContent = `Added ${symbol}.`;
    renderWatchlist();
    void scan();
  });
  element("rescan-button").addEventListener("click", () => void scan());

  return {
    show() {
      element("watchlist-status").textContent = "";
      render();
      if (Date.now() - lastScan > STALE_MS) void scan();
    },
    hide() {},
  };
}
