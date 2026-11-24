import { marketClock } from "./marketClock";
import { createAccountMenu } from "./accountMenu";
import {
  indicatorAlerts,
  indicatorFiredMessage,
  seriesKey,
} from "./indicatorAlerts";
import {
  playSound,
  setSoundEnabled,
  soundEnabled,
  soundForTrades,
} from "./sounds";
import "./style.css";
import {
  desktopState,
  desktopWanted,
  notifyDesktop,
  permissionNow,
  setDesktopWanted,
} from "./desktopAlerts";
import { element, type Page, repeat, showToast } from "./dom";
import { createAnalysisPage } from "./pages/analysis";
import { createFuturePage } from "./pages/future";
import { createGuidePage } from "./pages/guide";
import { createHomePage } from "./pages/home";
import { createIdeasPage } from "./pages/ideas";
import { createLearnPage } from "./pages/learn";
import { createLogPage } from "./pages/log";
import { createOptionsPage } from "./pages/options";
import { createPracticePage } from "./pages/practice";
import { createTimeMachinePage } from "./pages/timeMachinePage";
import { createSentimentPage } from "./pages/sentiment";
import { createStrategiesPage } from "./pages/strategies";
import { createTradePage } from "./pages/trade";
import { createPageGuide } from "./pageGuide";
import { fetchChart, fetchQuotes } from "./marketApi";
import { alerts, firedMessage } from "./alerts";
import { checkBadges, renderBadges } from "./badgeTracker";
import { onOrderEvent, onStoreChange, setQuotes, store } from "./store";
import { hasSeenTour, startTour } from "./tour";
import { createUnlocks } from "./unlockControls";

function showSearchError(message: string | null) {
  const error = element("search-error");
  error.textContent = message ?? "";
  error.hidden = message === null;
}

const trade = createTradePage(showSearchError);
const options = createOptionsPage(showSearchError);
const analysis = createAnalysisPage();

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

const pages: Record<string, { page: Page; elementId: string }> = {
  learn: { page: createLearnPage(openSymbol), elementId: "page-learn" },
  guide: { page: createGuidePage(), elementId: "page-booklet" },
  home: {
    page: createHomePage(openSymbol, openOptions, (weekStart) => {
      analysis.openReport(weekStart);
      location.hash = "#analysis";
    }),
    elementId: "page-home",
  },
  trade: { page: trade, elementId: "page-trade" },
  log: { page: createLogPage(), elementId: "page-log" },
  options: { page: options, elementId: "page-options" },
  analysis: { page: analysis, elementId: "page-analysis" },
  suggestions: {
    page: createIdeasPage(openSymbol, openOptions),
    elementId: "page-suggestions",
  },
  future: { page: createFuturePage(), elementId: "page-future" },
  strategies: { page: createStrategiesPage(), elementId: "page-strategies" },
  time: { page: createTimeMachinePage(), elementId: "page-time" },
  practice: { page: createPracticePage(), elementId: "page-practice" },
  sentiment: {
    page: createSentimentPage(openSymbol),
    elementId: "page-sentiment",
  },
};

let currentPage: string | null = null;
// Beginner levels: leave a page that just locked (say, after switching to Beginner).
const unlocks = createUnlocks(() => {
  if (currentPage && unlocks.pageLocked(currentPage)) location.hash = "#home";
});
const pageGuide = createPageGuide((mode) => unlocks.setMode(mode));

function route() {
  const name = location.hash.slice(1);
  let next = name in pages ? name : "home";
  if (unlocks.pageLocked(next)) {
    const label =
      document.querySelector(`[data-page="${next}"] span`)?.textContent ??
      "That page";
    showToast(
      `🔒 ${label} isn't unlocked yet in Beginner. Home shows your next unlock, or switch to Advanced.`,
      "neutral",
    );
    history.replaceState(null, "", "#home");
    next = "home";
  }
  if (next === currentPage) return;
  if (currentPage) {
    pages[currentPage].page.hide();
    element(pages[currentPage].elementId).hidden = true;
  }
  currentPage = next;
  // A search error belongs to the page it happened on.
  showSearchError(null);
  element(pages[next].elementId).hidden = false;
  pageGuide.show(next);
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

/**
 * The top bar's status: the dot is green while live quotes say the market is
 * open, and the text counts down to the next open, close, or session change.
 * A page's "Reconnecting…" stays until prices come back.
 */
function renderMarketStatus() {
  const status = element("market-status");
  if (status.dataset.state === "warn") return;
  status.textContent = marketClock(Date.now()).text;
}
onStoreChange(() => {
  const quotes = Object.values(store.quotes);
  if (quotes.length === 0) return;
  const open = quotes.some((quote) => quote.marketOpen);
  element("market-status").dataset.state = open ? "live" : "closed";
  renderMarketStatus();
});
repeat(renderMarketStatus, 30_000);

/** Sets off price alerts as prices arrive, wherever you are in the app. */
onStoreChange(() => {
  const fired = alerts.check(store.prices, Date.now());
  for (const alert of fired) {
    showToast(firedMessage(alert), "neutral");
    notifyDesktop(
      `${alert.symbol} price alert`,
      firedMessage(alert),
      `price-${alert.id}-${alert.fires ?? 1}`,
      () => openSymbol(alert.symbol),
    );
  }
  if (fired.length > 0) playSound("alert");
});

/** Announces automatic fills (limit orders, stops, targets) wherever you are in the app. */
onOrderEvent((event) => {
  showToast(event.message, event.tone);
  notifyDesktop(
    `${event.symbol} order`,
    event.message,
    `order-${event.symbol}-${Date.now()}`,
    () => openSymbol(event.symbol),
  );
});

const ORDER_WATCH_MS = 4000;

/** Keeps prices fresh for every stock with an open order, exit plan, or alert, on any page, so they fire on time. */
repeat(() => {
  const { account } = store;
  const watched = new Set([
    ...account.orders.map((order) => order.symbol),
    ...Object.values(account.positions)
      .filter((p) => p.stopLoss !== undefined || p.takeProfit !== undefined)
      .map((p) => p.symbol),
    ...alerts.waiting.map((alert) => alert.symbol),
  ]);
  if (watched.size === 0) return;
  fetchQuotes([...watched].slice(0, 20))
    .then(setQuotes)
    .catch(() => {
      // The next check tries again.
    });
}, ORDER_WATCH_MS);

const INDICATOR_CHECK_MS = 60_000;

/** Checks indicator alerts about once a minute on any page, one chart load per stock and candle size. */
repeat(() => {
  const waiting = indicatorAlerts.waiting;
  if (waiting.length === 0) return;
  const series = new Map(
    waiting.map((alert) => [seriesKey(alert), alert] as const),
  );
  void Promise.allSettled(
    [...series.entries()].map(async ([key, alert]) => {
      const chart = await fetchChart(alert.symbol, alert.candles);
      return [key, chart.candles.map((candle) => candle.close)] as const;
    }),
  ).then((results) => {
    const closes = Object.fromEntries(
      results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      ),
    );
    const fired = indicatorAlerts.check(closes, Date.now());
    for (const alert of fired) {
      showToast(indicatorFiredMessage(alert), "neutral");
      notifyDesktop(
        `${alert.symbol} indicator alert`,
        indicatorFiredMessage(alert),
        `indicator-${alert.id}-${alert.fires ?? 1}`,
        () => openSymbol(alert.symbol),
      );
    }
    if (fired.length > 0) playSound("alert");
  });
}, INDICATOR_CHECK_MS);

/** The tour runs on Home, where every step's target is on screen. */
function openTour() {
  location.hash = "#home";
  route();
  startTour(() => openSymbol("SPY"));
}

element("tour-button").addEventListener("click", openTour);
createAccountMenu();

// Sounds: a click, chime, or low note as each trade fills, with a switch in the top bar.
const soundButton = element("sound-button");
function showSoundState() {
  const on = soundEnabled(localStorage);
  soundButton.setAttribute("aria-pressed", String(on));
  soundButton.textContent = on ? "Sound on" : "Sound off";
}
soundButton.addEventListener("click", () => {
  setSoundEnabled(localStorage, !soundEnabled(localStorage));
  showSoundState();
  // Proof it works, and the click browsers need before audio can play.
  playSound("fill");
});
showSoundState();

// Desktop alerts: pop-up notifications while the app is out of sight, with a switch next to Sound.
const desktopButton = element("desktop-alerts-button");
function showDesktopState() {
  const state = desktopState(desktopWanted(localStorage), permissionNow());
  desktopButton.hidden = state === "unsupported";
  desktopButton.setAttribute("aria-pressed", String(state === "on"));
  desktopButton.textContent =
    state === "on"
      ? "Desktop alerts on"
      : state === "blocked"
        ? "Desktop alerts blocked"
        : "Desktop alerts off";
}
desktopButton.addEventListener("click", async () => {
  const state = desktopState(desktopWanted(localStorage), permissionNow());
  if (state === "blocked") {
    showDesktopState();
    showToast(
      "Your browser blocks notifications for this site. Allow them in the site settings (the icon left of the address), then click again.",
      "neutral",
    );
    return;
  }
  if (state === "on") {
    setDesktopWanted(localStorage, false);
    showDesktopState();
    showToast("Desktop alerts off.", "neutral");
    return;
  }
  // Browsers only ask for permission after a click, so ask here.
  if (permissionNow() === "default") await Notification.requestPermission();
  const allowed = permissionNow() === "granted";
  setDesktopWanted(localStorage, allowed);
  showDesktopState();
  showToast(
    allowed
      ? "Desktop alerts on: alerts and automatic fills pop up while the app is in another tab or window."
      : "Notifications weren't allowed, so desktop alerts stay off.",
    "neutral",
  );
});
showDesktopState();
let soundTrades = store.account.trades;
onStoreChange(() => {
  if (store.account.trades === soundTrades) return;
  const sound = soundForTrades(soundTrades, store.account.trades);
  soundTrades = store.account.trades;
  if (sound) playSound(sound);
});

window.addEventListener("hashchange", route);
route();

// Badges: a quiet first check, then announce new ones after trades and on
// every page change (games save their scores as you play).
renderBadges();
checkBadges(false);
let badgeTrades = store.account.trades;
onStoreChange(() => {
  if (store.account.trades === badgeTrades) return;
  badgeTrades = store.account.trades;
  checkBadges(true);
});
window.addEventListener("hashchange", () => checkBadges(true));
setInterval(() => checkBadges(true), 5000);
if (!hasSeenTour(localStorage) && currentPage === "home") openTour();
