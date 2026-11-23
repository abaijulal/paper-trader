import { createMoversPanel } from "../moversPanel";
import { cell, element, type Page } from "../dom";
import { direction, formatMoney, formatPercent } from "../format";
import { fetchChart } from "../marketApi";
import { type Idea, scanSymbol, type Snapshot } from "../signals";
import { store } from "../store";
import { createScreenerPanel } from "../screenerPanel";
import { createSeasonPanel } from "../seasonPanel";
import { watchlist } from "../watchlist";

/** Rescan when the page opens if the last scan is older than this. */
const STALE_MS = 5 * 60_000;
const LEAN_LABELS = { bullish: "Bullish", bearish: "Bearish", watch: "Watch" };

export function createIdeasPage(
  openSymbol: (symbol: string) => void,
  openOptions: (symbol: string) => void,
): Page {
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
    return [...new Set([...watchlist.symbols, ...held])];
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
      ...watchlist.symbols.map((symbol) => {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = symbol;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove ${symbol}`);
        remove.addEventListener("click", () => {
          watchlist.remove(symbol);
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
    const problem = watchlist.add(symbol);
    if (problem) {
      message.textContent = problem;
      return;
    }
    input.value = "";
    message.textContent = `Added ${symbol}.`;
    renderWatchlist();
    void scan();
  });
  // ---------- Ideas / Screener ----------

  const VIEW_KEY = "paper-ideas-view-v1";
  let view: "ideas" | "screener" | "season" | "movers" = "ideas";
  try {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved === "screener" || saved === "season" || saved === "movers") {
      view = saved;
    }
  } catch {
    // Start on Ideas.
  }
  const screener = createScreenerPanel(openSymbol);
  const season = createSeasonPanel();
  const movers = createMoversPanel(openSymbol);
  const SUBTITLES = {
    ideas:
      "Chart signals on your watchlist, explained. Practice ideas to learn from, not financial advice.",
    screener:
      "Filter popular stocks by what their charts are doing, then click one to open it. Practice ideas, not financial advice.",
    season:
      "How a stock has usually done in each month and on each weekday over the last 10 years.",
    movers:
      "Today's biggest gainers, losers, and most traded stocks. Click one to open its chart.",
  };

  function showView(next: typeof view) {
    view = next;
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      // The view lasts until the page closes.
    }
    element("ideas-view-ideas").setAttribute(
      "aria-pressed",
      String(view === "ideas"),
    );
    element("ideas-view-screener").setAttribute(
      "aria-pressed",
      String(view === "screener"),
    );
    element("ideas-view-season").setAttribute(
      "aria-pressed",
      String(view === "season"),
    );
    element("ideas-view-movers").setAttribute(
      "aria-pressed",
      String(view === "movers"),
    );
    element("ideas-subtitle").textContent = SUBTITLES[view];
    element("ideas-view").hidden = view !== "ideas";
    element("screener-view").hidden = view !== "screener";
    element("season-view").hidden = view !== "season";
    element("movers-view").hidden = view !== "movers";
    // Rescan only means something for Ideas and the Screener.
    element("rescan-button").hidden = view === "season";
    if (view === "movers") movers.show();
    else if (view === "screener") screener.show();
    else if (view === "season") season.open();
    else if (Date.now() - lastScan > STALE_MS) void scan();
  }

  element("ideas-view-ideas").addEventListener("click", () =>
    showView("ideas"),
  );
  element("ideas-view-screener").addEventListener("click", () =>
    showView("screener"),
  );
  element("ideas-view-season").addEventListener("click", () =>
    showView("season"),
  );
  element("ideas-view-movers").addEventListener("click", () =>
    showView("movers"),
  );
  // The heatmap lives on Sentiment; jump there and bring it into view.
  element("ideas-heatmap").addEventListener("click", () => {
    window.addEventListener(
      "hashchange",
      () =>
        requestAnimationFrame(() =>
          element("map-heading").scrollIntoView({ block: "start" }),
        ),
      { once: true },
    );
    location.hash = "#sentiment";
  });
  element("rescan-button").addEventListener("click", () => {
    if (view === "movers") movers.refresh();
    else if (view === "screener") screener.rescan();
    else void scan();
  });

  // The Trade page edits the same list: drop removed stocks, rescan for new ones.
  watchlist.onChange(() => {
    const wanted = new Set(symbolsToScan());
    snapshots = snapshots.filter((snapshot) => wanted.has(snapshot.symbol));
    ideas = ideas.filter((idea) => wanted.has(idea.symbol));
    const scanned = new Set(snapshots.map((snapshot) => snapshot.symbol));
    if ([...wanted].some((symbol) => !scanned.has(symbol))) lastScan = 0;
    render();
  });

  return {
    show() {
      element("watchlist-status").textContent = "";
      render();
      showView(view);
    },
    hide() {},
  };
}
