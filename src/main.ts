import "./style.css";
import { element, type Page } from "./dom";
import { createHomePage } from "./pages/home";
import { createLogPage } from "./pages/log";
import { createOptionsPage } from "./pages/options";
import { createTradePage } from "./pages/trade";
import { onStoreChange, store } from "./store";

function showSearchError(message: string | null) {
  const error = element("search-error");
  error.textContent = message ?? "";
  error.hidden = message === null;
}

const trade = createTradePage(showSearchError);
const options = createOptionsPage(showSearchError);

/** Opens a symbol on the Trade page, from search or a position. */
function openSymbol(symbol: string) {
  trade.openSymbol(symbol);
  location.hash = "#trade";
}

/** Opens a symbol's option chain. */
function openOptions(symbol: string) {
  options.openSymbol(symbol);
  location.hash = "#options";
}

/** Pages still to be built show a short note about what's coming. */
function comingSoon(title: string, text: string): Page {
  return {
    show() {
      element("coming-title").textContent = title;
      element("coming-text").textContent = text;
    },
    hide() {},
  };
}

const pages: Record<string, { page: Page; elementId: string }> = {
  home: {
    page: createHomePage(openSymbol, openOptions),
    elementId: "page-home",
  },
  trade: { page: trade, elementId: "page-trade" },
  log: { page: createLogPage(), elementId: "page-log" },
  options: { page: options, elementId: "page-options" },
  analysis: {
    page: comingSoon(
      "Analysis",
      "Coming soon: AI reads your trades and points out the strategies you use and the patterns in your wins and losses.",
    ),
    elementId: "page-coming",
  },
  suggestions: {
    page: comingSoon(
      "Ideas",
      "Coming soon: trade ideas from chart signals, explained in plain words. Practice ideas, not financial advice.",
    ),
    elementId: "page-coming",
  },
  sentiment: {
    page: comingSoon(
      "Market sentiment",
      "Coming soon: how the market feels today, from the indexes, the VIX, sectors, and the news.",
    ),
    elementId: "page-coming",
  },
};

let currentPage: string | null = null;

function route() {
  const name = location.hash.slice(1);
  const next = name in pages ? name : "home";
  if (next === currentPage) return;
  if (currentPage) {
    pages[currentPage].page.hide();
    element(pages[currentPage].elementId).hidden = true;
  }
  currentPage = next;
  element(pages[next].elementId).hidden = false;
  pages[next].page.show();
  document
    .querySelectorAll<HTMLAnchorElement>("[data-page]")
    .forEach((link) => {
      if (link.dataset.page === next) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
}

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
  // Searching from Options shows that stock's options; anywhere else, its chart.
  if (currentPage === "options") {
    openOptions(wanted);
  } else {
    openSymbol(wanted);
  }
});

/** The market is open if any quote we have says so. */
onStoreChange(() => {
  const quotes = Object.values(store.quotes);
  if (quotes.length === 0) return;
  const open = quotes.some((quote) => quote.marketOpen);
  const status = element("market-status");
  status.textContent = open ? "Market open · live" : "Market closed";
  status.dataset.state = open ? "live" : "closed";
});

window.addEventListener("hashchange", route);
route();
