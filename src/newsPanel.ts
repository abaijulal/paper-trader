import { element } from "./dom";
import { fetchNews, type Headline } from "./marketApi";

/** Headlines change slowly; reuse a stock's list for this long. */
const FRESH_MS = 5 * 60_000;

/** "12 min ago", "3 hr ago", or "2 d ago" for a time in seconds since 1970. */
export function headlineAge(seconds: number, nowMs = Date.now()): string {
  const minutes = Math.round((nowMs / 1000 - seconds) / 60);
  if (minutes < 60) return `${Math.max(minutes, 1)} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} hr ago` : `${Math.round(hours / 24)} d ago`;
}

/** A headline as a link with its publisher, age, and tickers underneath. */
export function headlineParts(headline: Headline): [HTMLElement, HTMLElement] {
  const link = document.createElement("a");
  link.href = headline.link;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = headline.title;
  const meta = document.createElement("span");
  meta.className = "muted news-meta";
  meta.textContent = [
    headline.publisher,
    headlineAge(headline.time),
    headline.tickers.slice(0, 4).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
  return [link, meta];
}

/** The News tab under the Trade chart: recent headlines about the stock on screen. */
export function createNewsPanel(currentSymbol: () => string) {
  const list = element("trade-news-list");
  const status = element("trade-news-status");
  const cache = new Map<string, { headlines: Headline[]; loadedAt: number }>();
  let shown = "";

  const isOpen = () =>
    element("tab-news").getAttribute("aria-selected") === "true";

  function draw(symbol: string, headlines: Headline[]) {
    shown = symbol;
    list.replaceChildren(
      ...headlines.map((headline) => {
        const item = document.createElement("li");
        item.append(...headlineParts(headline));
        return item;
      }),
    );
    status.hidden = headlines.length > 0;
    status.textContent = `No recent headlines about ${symbol}.`;
    status.className = "empty";
  }

  /** Shows the current stock's headlines if the tab is open, loading them when stale. */
  async function refresh() {
    if (!isOpen()) return;
    const symbol = currentSymbol();
    const saved = cache.get(symbol);
    if (saved && Date.now() - saved.loadedAt < FRESH_MS) {
      if (shown !== symbol) draw(symbol, saved.headlines);
      return;
    }
    if (shown !== symbol) list.replaceChildren();
    status.hidden = false;
    status.className = "empty";
    status.textContent = `Loading ${symbol} headlines…`;
    try {
      const headlines = await fetchNews([symbol]);
      cache.set(symbol, { headlines, loadedAt: Date.now() });
      // The chart may have moved to another stock while this loaded.
      if (currentSymbol() === symbol) draw(symbol, headlines);
    } catch {
      if (currentSymbol() !== symbol) return;
      status.hidden = false;
      status.className = "empty error";
      status.textContent = `Couldn't load ${symbol} headlines. Click News again to retry.`;
    }
  }

  element("tab-news").addEventListener("click", () => void refresh());

  return { refresh: () => void refresh() };
}
