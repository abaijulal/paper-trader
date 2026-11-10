import { element, type Page, repeat } from "../dom";
import { direction, formatPercent } from "../format";
import {
  fetchChart,
  fetchNews,
  fetchQuotes,
  type Headline,
  type NewsScores,
  scoreNews,
} from "../marketApi";
import {
  breadthPart,
  type GaugePart,
  gaugeLabel,
  gaugeScore,
  momentumPart,
  safeHavenPart,
  volatilityPart,
} from "../sentiment";
import { heatColor, mapSummary, marketMap } from "../marketMap";
import { MAP_STOCKS } from "../sectors";
import { setQuotes, store } from "../store";

const INDEXES = [
  { symbol: "^GSPC", label: "S&P 500" },
  { symbol: "^IXIC", label: "Nasdaq" },
  { symbol: "^DJI", label: "Dow" },
  { symbol: "^RUT", label: "Russell 2000" },
  { symbol: "^VIX", label: "VIX (fear)" },
];
const SECTORS = [
  { symbol: "XLK", label: "Tech" },
  { symbol: "XLC", label: "Communication" },
  { symbol: "XLY", label: "Consumer disc." },
  { symbol: "XLF", label: "Financials" },
  { symbol: "XLV", label: "Health care" },
  { symbol: "XLI", label: "Industrials" },
  { symbol: "XLE", label: "Energy" },
  { symbol: "XLB", label: "Materials" },
  { symbol: "XLP", label: "Staples" },
  { symbol: "XLU", label: "Utilities" },
  { symbol: "XLRE", label: "Real estate" },
];
const NEWS_SYMBOLS = ["SPY", "QQQ", "DIA"];
const QUOTES_POLL_MS = 10_000;
/** The map has ~50 stocks (three batches of quotes), so it refreshes less often. */
const MAP_POLL_MS = 30_000;
const QUOTE_BATCH = 20;
/** Daily history and news change slowly; refresh them when the page opens after this long. */
const STALE_MS = 10 * 60_000;
const SCORES_KEY = "paper-news-scores-v1";

/** Where on the gauge's half circle a score sits (0 at the left, 100 at the right). */
function gaugePoint(score: number, radius: number) {
  const angle = Math.PI * (1 - score / 100);
  return {
    x: 100 + radius * Math.cos(angle),
    y: 100 - radius * Math.sin(angle),
  };
}

const GAUGE_BANDS = [
  { from: 0, to: 25, color: "#ef5350" },
  { from: 25, to: 45, color: "#f57c4c" },
  { from: 45, to: 55, color: "#787b86" },
  { from: 55, to: 75, color: "#66bb6a" },
  { from: 75, to: 100, color: "#26a69a" },
];

function gaugeSvg(score: number | null): string {
  const bands = GAUGE_BANDS.map(({ from, to, color }) => {
    const start = gaugePoint(from, 80);
    const end = gaugePoint(to, 80);
    return `<path d="M ${start.x} ${start.y} A 80 80 0 0 1 ${end.x} ${end.y}" stroke="${color}" stroke-width="16" fill="none" />`;
  }).join("");
  const needle =
    score === null
      ? ""
      : (() => {
          const tip = gaugePoint(score, 68);
          return `<line x1="100" y1="100" x2="${tip.x}" y2="${tip.y}" stroke="#d1d4dc" stroke-width="3" stroke-linecap="round" /><circle cx="100" cy="100" r="5" fill="#d1d4dc" />`;
        })();
  const label =
    score === null
      ? ""
      : `<text x="100" y="92" text-anchor="middle" font-size="22" font-weight="700" fill="#d1d4dc">${Math.round(score)}</text>`;
  return `<svg viewBox="0 0 200 110" aria-hidden="true">${bands}${needle}${label}</svg>`;
}

function timeAgo(seconds: number): string {
  const minutes = Math.round((Date.now() / 1000 - seconds) / 60);
  if (minutes < 60) return `${Math.max(minutes, 1)} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} hr ago` : `${Math.round(hours / 24)} d ago`;
}

function loadScores(): NewsScores | null {
  try {
    return JSON.parse(localStorage.getItem(SCORES_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function createSentimentPage(
  openSymbol: (symbol: string) => void,
): Page {
  let parts: GaugePart[] = [];
  let gaugeLoadedAt = 0;
  let headlines: Headline[] = [];
  let newsLoadedAt = 0;
  let scores = loadScores();
  let scoring = false;
  let stopPolling = () => {};

  // ---------- Gauge ----------

  async function closesOf(symbol: string): Promise<number[]> {
    try {
      return (await fetchChart(symbol, "1D")).candles.map((c) => c.close);
    } catch {
      return [];
    }
  }

  async function loadGauge() {
    element("gauge-label").textContent = "Loading…";
    const [vix, index, stocks, bonds, ...sectors] = await Promise.all(
      ["^VIX", "^GSPC", "SPY", "TLT", ...SECTORS.map((s) => s.symbol)].map(
        closesOf,
      ),
    );
    parts = [
      volatilityPart(vix),
      momentumPart(index),
      breadthPart(sectors),
      safeHavenPart(stocks, bonds),
    ].filter((part): part is GaugePart => part !== null);
    gaugeLoadedAt = Date.now();
    renderGauge();
  }

  function renderGauge() {
    const score = gaugeScore(parts);
    const gauge = element("gauge");
    gauge.innerHTML = gaugeSvg(score);
    gauge.setAttribute(
      "aria-label",
      score === null
        ? "Gauge unavailable"
        : `Fear and greed score ${Math.round(score)} of 100`,
    );
    element("gauge-label").textContent =
      score === null
        ? "Couldn't load market history. Try again in a minute."
        : gaugeLabel(score);
    element("gauge-parts").replaceChildren(
      ...parts.map((part) => {
        const item = document.createElement("li");
        const top = document.createElement("div");
        top.className = "gauge-part-top";
        const name = document.createElement("strong");
        name.textContent = part.name;
        const value = document.createElement("span");
        value.textContent = `${Math.round(part.score)} · ${gaugeLabel(part.score)}`;
        top.append(name, value);
        const bar = document.createElement("div");
        bar.className = "gauge-bar";
        const fill = document.createElement("span");
        fill.style.width = `${part.score}%`;
        bar.append(fill);
        const reading = document.createElement("p");
        reading.className = "muted";
        reading.textContent = `${part.reading}. ${part.meaning}`;
        item.append(top, bar, reading);
        return item;
      }),
    );
  }

  // ---------- Indexes and sectors ----------

  async function pollQuotes() {
    try {
      setQuotes(
        await fetchQuotes([
          ...INDEXES.map((i) => i.symbol),
          ...SECTORS.map((s) => s.symbol),
        ]),
      );
      renderMarkets();
    } catch {
      // Keep the last numbers; the next poll retries.
    }
  }

  const dayMove = (symbol: string) => {
    const quote = store.quotes[symbol];
    return quote ? quote.price / quote.previousClose - 1 : null;
  };

  function renderMarkets() {
    element("sentiment-indexes").replaceChildren(
      ...INDEXES.map(({ symbol, label }) => {
        const quote = store.quotes[symbol];
        const move = dayMove(symbol);
        const tile = document.createElement("div");
        tile.className = "index-tile";
        const name = document.createElement("span");
        name.className = "index-name";
        name.textContent = label;
        const price = document.createElement("span");
        price.className = "index-price";
        price.textContent = quote
          ? quote.price.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : "—";
        const change = document.createElement("span");
        change.textContent = move === null ? "" : formatPercent(move);
        change.className = move === null ? "" : direction(move);
        tile.append(name, price, change);
        return tile;
      }),
    );
    const sorted = [...SECTORS].sort(
      (a, b) => (dayMove(b.symbol) ?? 0) - (dayMove(a.symbol) ?? 0),
    );
    element("sector-heatmap").replaceChildren(
      ...sorted.map(({ symbol, label }) => {
        const move = dayMove(symbol);
        const tile = document.createElement("div");
        tile.className = "heat-tile";
        tile.title = `${label} (${symbol})`;
        // Sector funds move less than single stocks: full color at ±2%.
        tile.style.background = heatColor(move, 0.02);
        const name = document.createElement("span");
        name.textContent = label;
        const change = document.createElement("strong");
        change.textContent = move === null ? "—" : formatPercent(move);
        tile.append(name, change);
        return tile;
      }),
    );
  }

  // ---------- Market map ----------

  async function pollMap() {
    const batches: string[][] = [];
    for (let i = 0; i < MAP_STOCKS.length; i += QUOTE_BATCH) {
      batches.push(MAP_STOCKS.slice(i, i + QUOTE_BATCH));
    }
    const results = await Promise.allSettled(
      batches.map((batch) => fetchQuotes(batch)),
    );
    const quotes = results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    );
    if (quotes.length > 0) setQuotes(quotes);
    renderMap(quotes.length === 0);
  }

  function renderMap(failed = false) {
    const sectors = marketMap(MAP_STOCKS, dayMove);
    const summary = mapSummary(sectors);
    element("map-summary").textContent =
      summary ??
      (failed ? "Couldn't load prices. Trying again soon." : "Loading prices…");
    element("market-map").replaceChildren(
      ...sectors.map(({ sector, average, stocks }) => {
        const block = document.createElement("div");
        block.className = "map-sector";
        // Bigger sectors get more room.
        block.style.flexGrow = String(stocks.length);
        const title = document.createElement("h3");
        title.textContent =
          average === null ? sector : `${sector} ${formatPercent(average)}`;
        const tiles = document.createElement("div");
        tiles.className = "map-tiles";
        tiles.append(
          ...stocks.map(({ symbol, move }) => {
            const quote = store.quotes[symbol];
            const tile = document.createElement("button");
            tile.type = "button";
            tile.className = "map-tile";
            tile.style.background = heatColor(move);
            tile.title = quote
              ? `${quote.name}: $${quote.price.toFixed(2)}`
              : symbol;
            const name = document.createElement("strong");
            name.textContent = symbol;
            const change = document.createElement("span");
            change.textContent = move === null ? "—" : formatPercent(move);
            tile.append(name, change);
            tile.addEventListener("click", () => openSymbol(symbol));
            return tile;
          }),
        );
        block.append(title, tiles);
        return block;
      }),
    );
  }

  // ---------- News ----------

  async function loadNews() {
    const status = element("news-status");
    status.className = "status";
    status.textContent = "Loading headlines…";
    try {
      headlines = await fetchNews(NEWS_SYMBOLS);
      newsLoadedAt = Date.now();
      status.textContent = headlines.length
        ? ""
        : "No headlines right now. Check back later.";
    } catch (error) {
      status.textContent = `Couldn't load headlines: ${(error as Error).message}`;
      status.className = "status error";
    }
    renderNews();
  }

  async function score() {
    const status = element("news-status");
    scoring = true;
    status.className = "status";
    status.textContent = "Reading the headlines…";
    renderNews();
    try {
      scores = await scoreNews(
        headlines.map(({ id, title }) => ({ id, title })),
      );
      localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
      status.textContent = "";
    } catch (error) {
      status.textContent = (error as Error).message;
      status.className = "status error";
    } finally {
      scoring = false;
      renderNews();
    }
  }

  function renderNews() {
    const button = element<HTMLButtonElement>("score-news-button");
    button.disabled = scoring || headlines.length === 0;
    button.textContent = scoring ? "Scoring…" : "Score headlines with AI";

    const scoreById = new Map(
      (scores?.scores ?? []).map((entry) => [entry.id, entry]),
    );
    const scoredShown = headlines.some((headline) =>
      scoreById.has(headline.id),
    );
    element("news-mood").hidden = !scores || !scoredShown;
    if (scores && scoredShown) {
      const mood = element("news-mood-label");
      mood.textContent = `Overall: ${scores.mood}`;
      mood.className = `lean mood-${scores.mood}`;
      element("news-summary").textContent = scores.summary;
    }

    element("news-list").replaceChildren(
      ...headlines.map((headline) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = headline.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = headline.title;
        const meta = document.createElement("span");
        meta.className = "muted news-meta";
        const tickers = headline.tickers.slice(0, 4).join(", ");
        meta.textContent = [headline.publisher, timeAgo(headline.time), tickers]
          .filter(Boolean)
          .join(" · ");
        const scored = scoreById.get(headline.id);
        if (scored) {
          const tag = document.createElement("span");
          tag.className = `mood-tag mood-${scored.mood}`;
          tag.textContent = scored.mood;
          tag.title = scored.reason;
          item.append(tag);
        }
        item.append(link, meta);
        if (scored) {
          const reason = document.createElement("span");
          reason.className = "muted news-reason";
          reason.textContent = scored.reason;
          item.append(reason);
        }
        return item;
      }),
    );
  }

  element("score-news-button").addEventListener("click", () => void score());

  return {
    show() {
      renderGauge();
      renderMarkets();
      renderNews();
      if (Date.now() - gaugeLoadedAt > STALE_MS) void loadGauge();
      if (Date.now() - newsLoadedAt > STALE_MS) void loadNews();
      renderMap();
      const stopQuotes = repeat(() => void pollQuotes(), QUOTES_POLL_MS);
      const stopMap = repeat(() => void pollMap(), MAP_POLL_MS);
      stopPolling = () => {
        stopQuotes();
        stopMap();
      };
    },
    hide() {
      stopPolling();
    },
  };
}
