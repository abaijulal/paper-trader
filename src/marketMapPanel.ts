import { element } from "./dom";
import { formatPercent } from "./format";
import { fetchMarketCaps, fetchQuotes } from "./marketApi";
import {
  heatColor,
  type MapSector,
  mapSummary,
  marketMap,
  smallestCap,
  tileWeight,
  type TileSize,
} from "./marketMap";
import { MAP_STOCKS } from "./sectors";
import { bigMoney } from "./stockInfo";
import { setQuotes, store } from "./store";
import { type Rect, treemap } from "./treemap";
import { watchlist } from "./watchlist";

const QUOTE_BATCH = 20;
const SIZE_KEY = "paper-map-size-v1";
/** Room for a sector's name above its tiles. */
const SECTOR_HEADER = 18;
/** Space between sectors, and between tiles. */
const SECTOR_GAP = 4;
const TILE_GAP = 2;

/** Today's change for a symbol, from the latest quote. */
const dayMove = (symbol: string) => {
  const quote = store.quotes[symbol];
  return quote ? quote.price / quote.previousClose - 1 : null;
};

/** The map's height for its width: wide on a laptop, tall on a phone. */
function mapHeight(width: number): number {
  return width < 600
    ? Math.round(width * 1.5)
    : Math.round(Math.min(Math.max(width * 0.5, 380), 620));
}

const shrink = (rect: Rect, by: number): Rect => ({
  x: rect.x + by / 2,
  y: rect.y + by / 2,
  width: Math.max(0, rect.width - by),
  height: Math.max(0, rect.height - by),
});

const place = (node: HTMLElement, rect: Rect) => {
  node.style.left = `${rect.x}px`;
  node.style.top = `${rect.y}px`;
  node.style.width = `${rect.width}px`;
  node.style.height = `${rect.height}px`;
};

/**
 * The Market map on the Sentiment page: popular stocks plus the watchlist,
 * grouped by sector, tiles sized by company value and colored by today's move.
 */
export function createMarketMapPanel(openSymbol: (symbol: string) => void) {
  const container = element("market-map");
  const caps: Record<string, number> = {};
  const capsAsked = new Set<string>();
  let size: TileSize = "value";
  try {
    if (localStorage.getItem(SIZE_KEY) === "equal") size = "equal";
  } catch {
    // Without storage, the map starts sized by value.
  }

  const mapSymbols = () => [...new Set([...MAP_STOCKS, ...watchlist.symbols])];

  /** Loads company values not yet asked for (they change slowly). */
  async function loadCaps(symbols: string[]) {
    const needed = symbols.filter((symbol) => !capsAsked.has(symbol));
    if (needed.length === 0) return;
    needed.forEach((symbol) => capsAsked.add(symbol));
    try {
      Object.assign(caps, await fetchMarketCaps(needed.slice(0, 100)));
    } catch {
      // Ask again next time; until then those tiles take the smallest size.
      needed.forEach((symbol) => capsAsked.delete(symbol));
    }
  }

  async function poll() {
    const symbols = mapSymbols();
    const batches: string[][] = [];
    for (let i = 0; i < symbols.length; i += QUOTE_BATCH) {
      batches.push(symbols.slice(i, i + QUOTE_BATCH));
    }
    const [results] = await Promise.all([
      Promise.allSettled(batches.map((batch) => fetchQuotes(batch))),
      loadCaps(symbols),
    ]);
    const quotes = results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    );
    if (quotes.length > 0) setQuotes(quotes);
    render(quotes.length === 0);
  }

  function tile(stock: MapSector["stocks"][number], rect: Rect) {
    const { symbol, move, cap } = stock;
    const quote = store.quotes[symbol];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-tile";
    if (watchlist.symbols.includes(symbol)) button.classList.add("map-watch");
    place(button, rect);
    button.style.background = heatColor(move);
    const details = [
      quote ? `${quote.name}: $${quote.price.toFixed(2)}` : symbol,
      move === null ? "" : formatPercent(move),
      cap === null ? "" : `value ${bigMoney(cap)}`,
      watchlist.symbols.includes(symbol) ? "on your watchlist" : "",
    ].filter(Boolean);
    button.title = details.join(" · ");
    button.setAttribute("aria-label", details.join(", "));
    // Labels only where they fit; small tiles still have the tooltip.
    const { width, height } = rect;
    if (width >= 30 && height >= 16) {
      const name = document.createElement("strong");
      name.textContent = symbol;
      name.style.fontSize = `${Math.round(Math.min(Math.max(Math.sqrt(width * height) / 5, 10), 22))}px`;
      button.append(name);
      if (width >= 44 && height >= 32) {
        const change = document.createElement("span");
        change.textContent = move === null ? "—" : formatPercent(move);
        button.append(change);
      }
    }
    button.addEventListener("click", () => openSymbol(symbol));
    return button;
  }

  function render(failed = false) {
    const sectors = marketMap(mapSymbols(), dayMove, (symbol) =>
      symbol in caps ? caps[symbol] : null,
    );
    const summary = mapSummary(sectors);
    element("map-summary").textContent =
      summary ??
      (failed ? "Couldn't load prices. Trying again soon." : "Loading prices…");
    element("map-size-value").setAttribute(
      "aria-pressed",
      String(size === "value"),
    );
    element("map-size-equal").setAttribute(
      "aria-pressed",
      String(size === "equal"),
    );

    const width = container.clientWidth;
    if (width === 0) return; // Hidden: drawn when the page shows.
    const height = mapHeight(width);
    container.style.height = `${height}px`;
    const smallest = smallestCap(sectors);
    const weights = sectors.map((sector) =>
      sector.stocks.map((stock) => tileWeight(stock, size, smallest)),
    );
    const sectorRects = treemap(
      weights.map((list) => list.reduce((sum, w) => sum + w, 0)),
      { x: 0, y: 0, width, height },
    );
    container.replaceChildren(
      ...sectors.map((sector, i) => {
        const outer = shrink(sectorRects[i], SECTOR_GAP);
        const block = document.createElement("div");
        block.className = "map-sector";
        place(block, outer);
        const showName = outer.height >= 40 && outer.width >= 48;
        if (showName) {
          const title = document.createElement("h3");
          title.textContent =
            sector.average === null
              ? sector.sector
              : `${sector.sector} ${formatPercent(sector.average)}`;
          block.title = title.textContent;
          block.append(title);
        }
        const top = showName ? SECTOR_HEADER : 0;
        const tileRects = treemap(weights[i], {
          x: 0,
          y: top,
          width: outer.width,
          height: outer.height - top,
        });
        block.append(
          ...sector.stocks.map((stock, j) =>
            tile(stock, shrink(tileRects[j], TILE_GAP)),
          ),
        );
        return block;
      }),
    );
  }

  function setSize(next: TileSize) {
    size = next;
    try {
      localStorage.setItem(SIZE_KEY, next);
    } catch {
      // The choice lasts until the page closes.
    }
    render();
  }

  element("map-size-value").addEventListener("click", () => setSize("value"));
  element("map-size-equal").addEventListener("click", () => setSize("equal"));
  watchlist.onChange(() => void poll());
  // Redraw when the width changes (window resized, phone turned).
  let lastWidth = 0;
  new ResizeObserver(() => {
    if (container.clientWidth !== lastWidth) {
      lastWidth = container.clientWidth;
      render();
    }
  }).observe(container);

  return { poll, render };
}
