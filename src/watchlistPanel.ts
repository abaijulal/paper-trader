import { element, repeat } from "./dom";
import { direction, formatPercent } from "./format";
import { fetchQuotes, type Quote } from "./marketApi";
import { alerts } from "./alerts";
import {
  cachedEarnings,
  daysUntil,
  loadEarnings,
  UPCOMING_DAYS,
  whenText,
} from "./earnings";
import { stockNotes } from "./stockNotes";
import { setQuotes } from "./store";
import { watchlist } from "./watchlist";

const POLL_MS = 5000;
const SHOWN_KEY = "paper-watchlist-shown-v1";
/** The quotes route takes at most this many symbols per request. */
const BATCH = 20;

/** Fetches quotes for any number of symbols, 20 at a time. */
async function fetchAllQuotes(symbols: readonly string[]): Promise<Quote[]> {
  const batches: string[][] = [];
  for (let i = 0; i < symbols.length; i += BATCH) {
    batches.push(symbols.slice(i, i + BATCH));
  }
  return (await Promise.all(batches.map(fetchQuotes))).flat();
}

function loadShown(): boolean {
  try {
    return localStorage.getItem(SHOWN_KEY) !== "no";
  } catch {
    return true;
  }
}

/**
 * The watchlist column on the Trade page: live price and today's change for
 * each stock; clicking one opens its chart.
 */
export function createWatchlistPanel(options: {
  open: (symbol: string) => void;
  currentSymbol: () => string;
  /** Starts setting a price alert on `symbol`. */
  alert: (symbol: string) => void;
}): { start(): void; stop(): void; render(): void } {
  const page = element("page-trade");
  const panel = element("watch-panel");
  const toggle = element("watchlist-button");
  const rows = element("watch-rows");
  const status = element("watch-status");
  const quotes = new Map<string, Quote>();
  let shown = loadShown();
  let running = false;
  let stopPolling = () => {};
  let failed = false;

  async function poll() {
    const symbols = watchlist.symbols;
    if (symbols.length === 0) return;
    try {
      const fresh = await fetchAllQuotes(symbols);
      fresh.forEach((quote) => quotes.set(quote.symbol, quote));
      // Shared prices let alerts, stops, and limit orders on these stocks fire.
      setQuotes(fresh);
      failed = false;
    } catch {
      failed = true;
    }
    // Cached for 30 minutes, so most polls don't ask the server.
    await loadEarnings(symbols);
    render();
  }

  function row(symbol: string): HTMLLIElement {
    const quote = quotes.get(symbol);
    const item = document.createElement("li");
    const open = document.createElement("button");
    open.type = "button";
    open.className = "watch-row";
    if (symbol === options.currentSymbol()) {
      open.setAttribute("aria-current", "true");
    }
    const name = document.createElement("span");
    name.className = "watch-symbol";
    const watching = alerts.waiting.some((alert) => alert.symbol === symbol);
    name.textContent = watching ? `${symbol} 🔔` : symbol;
    name.title = quote?.name ?? symbol;
    const note = stockNotes.get(symbol);
    if (note) {
      const mark = document.createElement("span");
      mark.className = "watch-note";
      mark.textContent = "📝";
      mark.title = note;
      name.append(mark);
      name.title = `${name.title}. Note: ${note}`;
    }
    const earnings = cachedEarnings(symbol);
    if (earnings && daysUntil(earnings, Date.now()) <= UPCOMING_DAYS) {
      const tag = document.createElement("span");
      tag.className = "watch-earnings";
      tag.textContent = "E";
      tag.title = `Earnings ${whenText(earnings)}`;
      name.append(tag);
      name.title = `${name.title}. Earnings ${whenText(earnings)}`;
    }
    const price = document.createElement("span");
    price.className = "watch-price";
    price.textContent = quote ? quote.price.toFixed(2) : "—";
    const change = document.createElement("span");
    if (quote && quote.previousClose > 0) {
      const fraction = quote.price / quote.previousClose - 1;
      change.className = `watch-change ${direction(fraction * 100)}`;
      change.textContent = formatPercent(fraction);
    } else {
      change.className = "watch-change muted";
      change.textContent = "";
    }
    open.append(name, price, change);
    open.setAttribute(
      "aria-label",
      quote
        ? `Open ${symbol} chart, ${quote.price.toFixed(2)}, ${change.textContent} today`
        : `Open ${symbol} chart`,
    );
    open.addEventListener("click", () => options.open(symbol));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "watch-remove";
    remove.textContent = "×";
    remove.title = `Remove ${symbol}`;
    remove.setAttribute("aria-label", `Remove ${symbol} from the watchlist`);
    remove.addEventListener("click", () => watchlist.remove(symbol));
    const bell = document.createElement("button");
    bell.type = "button";
    bell.className = "watch-bell";
    bell.textContent = "🔔";
    bell.title = `Set a price alert on ${symbol}`;
    bell.setAttribute("aria-label", `Set a price alert on ${symbol}`);
    bell.addEventListener("click", () => options.alert(symbol));
    item.append(open, bell, remove);
    return item;
  }

  function render() {
    page.classList.toggle("with-watchlist", shown);
    panel.hidden = !shown;
    toggle.setAttribute("aria-pressed", String(shown));
    if (!shown) return;
    const symbols = watchlist.symbols;
    rows.replaceChildren(...symbols.map(row));
    element("watch-count").textContent = String(symbols.length);
    if (symbols.length === 0) {
      status.textContent = "Your watchlist is empty. Add a ticker below.";
    } else if (failed) {
      status.textContent = "Couldn't load prices. Trying again…";
    } else if (quotes.size === 0) {
      status.textContent = "Loading prices…";
    } else {
      status.textContent = "";
    }
  }

  function startPolling() {
    if (running && shown) stopPolling = repeat(() => void poll(), POLL_MS);
  }

  toggle.addEventListener("click", () => {
    shown = !shown;
    try {
      localStorage.setItem(SHOWN_KEY, shown ? "yes" : "no");
    } catch {
      // Without storage, the choice lasts until the page closes.
    }
    stopPolling();
    startPolling();
    render();
  });

  element("watch-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = element<HTMLInputElement>("watch-input");
    const problem = watchlist.add(input.value);
    element("watch-message").textContent = problem ?? "";
    if (problem) return;
    input.value = "";
    void poll();
  });

  watchlist.onChange(render);
  alerts.onChange(render);
  stockNotes.onChange(render);

  return {
    start() {
      running = true;
      startPolling();
      render();
    },
    stop() {
      running = false;
      stopPolling();
    },
    render,
  };
}
