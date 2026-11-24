import { activitySince } from "./lessons";
import type { Account } from "./portfolio";
import { closedTrades } from "./tradeStats";

/** Beginner adds guide cards and advice on top of the app; Advanced is the app as it is. */
export type Mode = "beginner" | "advanced";

/** What a page is for, shown at its top in Beginner mode. */
export interface PageGuide {
  title: string;
  text: string;
}

/** Keyed by page name (the part after # in the address). Start here is a guide already. */
export const PAGE_GUIDES: Record<string, PageGuide> = {
  guide: {
    title: "Guide: the whole app in one booklet",
    text: "Turn pages with Next and Previous or the ← → keys. Contents jumps to a chapter, and each chapter's link at the bottom opens that page of the app.",
  },
  home: {
    title: "Home: your account at a glance",
    text: "Account value is your cash plus what your stocks are worth right now. Below it are the stocks you own and your latest trades; click a stock to open its chart.",
  },
  trade: {
    title: "Trade: where you buy and sell",
    text: "Search a stock at the top, set Shares, and press Buy. Set a stop loss before buying so a bad trade can't cost too much. More chart tools unlock as you trade; Home shows the next one.",
  },
  options: {
    title: "Options: an advanced tool",
    text: "An option is a contract to buy (call) or sell (put) 100 shares at a set price by a set date. Options can lose all their value quickly, so get comfortable with stocks first. Click a price in the table to see what you could make or lose.",
  },
  log: {
    title: "Log: every trade you've made",
    text: "Each row is one buy or sell, newest first. Use the filters to see one stock or one side. Reset at the bottom starts your account over at $100,000.",
  },
  analysis: {
    title: "Analysis: how your trades went",
    text: "After you've sold a few times, this page shows how often you win, how big your wins and losses are, and which setups work for you. The colored bar at the top rates your results against the risk you took.",
  },
  future: {
    title: "Future: where your trading could lead",
    text: "The app replays your next trades 1,000 times, each one picked at random from your real results. The band shows where most runs end up. If the middle line points down, the way you trade now loses money over time.",
  },
  strategies: {
    title: "Strategies: test a plan on the past",
    text: "Write a rule in plain words, like “buy when RSI drops below 30, stop loss 5%”, and see how it would have done on real past prices. No money is used.",
  },
  suggestions: {
    title: "Ideas: chart signals worth a look",
    text: "The app scans a watchlist for chart signals and explains each one, including what could go wrong. They're ideas to practice on, not advice to follow.",
  },
  time: {
    title: "Time machine: trade real history",
    text: "Pick a famous stretch, like the 2022 bear market. Each day you can buy or sell at the close, then press Next day. The goal is to beat simply buying on day one and holding.",
  },
  practice: {
    title: "Practice: guess the next candle",
    text: "Look at the trend, the last few candles, and any support or resistance, then guess whether the price will be higher or lower 5 trading days later. The answer shows the stock and what really happened.",
  },
  sentiment: {
    title: "Sentiment: the market's mood",
    text: "The gauge combines four measures into one score from fear to greed. Fear usually follows a fast drop; greed follows a long rise. Use it as background, not as a reason to buy or sell. The market map below shows which sectors are leading today.",
  },
};

const MAX_ADVICE = 2;
const money = (amount: number) => `$${Math.abs(amount).toFixed(2)}`;

/**
 * Up to two pieces of advice for a page, drawn from the learner's own
 * trades and positions. Empty when nothing stands out.
 */
export function adviceFor(page: string, account: Account): string[] {
  const { trades } = activitySince(account, 0);
  const advice: string[] = [];
  const on = (...pages: string[]) => pages.includes(page);

  if (trades.length === 0 && on("home", "trade")) {
    advice.push(
      "You haven't traded yet. Start small: 1 share of SPY, with a stop loss a few dollars below the price. Start here walks you through it.",
    );
  }

  // Opening trades: buys, or sells that start a short. Newest first.
  const recentOpens = trades
    .filter((trade) => trade.realizedPnl === undefined)
    .slice(0, 3);
  if (
    recentOpens.length >= 2 &&
    recentOpens.every((trade) => trade.stopLoss === undefined) &&
    on("home", "trade", "log", "analysis")
  ) {
    advice.push(
      `Your last ${recentOpens.length} trades had no stop loss. Set one before you buy so a bad trade can't cost too much.`,
    );
  }

  const symbols = new Set(trades.map((trade) => trade.symbol));
  if (trades.length >= 3 && symbols.size === 1 && on("home", "trade")) {
    advice.push(
      `You've only traded ${[...symbols][0]}. Try a second stock to see how differently it moves.`,
    );
  }

  const positions = Object.values(account.positions);
  const invested = (quantity: number, cost: number) =>
    Math.abs(quantity * cost);
  const total =
    account.cash +
    positions.reduce((sum, p) => sum + invested(p.quantity, p.averageCost), 0);
  const biggest = positions
    .map((p) => ({
      symbol: p.symbol,
      share: invested(p.quantity, p.averageCost) / total,
    }))
    .sort((a, b) => b.share - a.share)[0];
  if (biggest && biggest.share > 0.5 && on("home", "trade")) {
    advice.push(
      `About ${Math.round(biggest.share * 100)}% of your account is in ${biggest.symbol}. Many traders keep any one stock to a small slice, so one bad day can't sink the account.`,
    );
  }

  // Analysis counts options too, so its tips must use the same closed trades
  // as the stats beside them (an 11/10 agent run saw "3" next to "6").
  const allClosed = closedTrades(account.trades);
  const wins = allClosed.filter((trade) => trade.pnl > 0);
  const losses = allClosed.filter((trade) => trade.pnl < 0);
  const average = (list: typeof allClosed) =>
    list.reduce((sum, trade) => sum + trade.pnl, 0) / list.length;
  if (
    allClosed.length >= 3 &&
    wins.length > 0 &&
    losses.length > 0 &&
    Math.abs(average(losses)) > average(wins) &&
    on("analysis", "log")
  ) {
    advice.push(
      `Your average loss (${money(average(losses))}) is bigger than your average win (${money(average(wins))}). A closer stop or letting winners reach your target can even that out.`,
    );
  }

  if (allClosed.length > 0 && allClosed.length < 5 && on("analysis")) {
    advice.push(
      `With only ${allClosed.length} closed trade${allClosed.length === 1 ? "" : "s"}, these numbers can swing a lot. Keep trading before reading too much into them.`,
    );
  }

  return advice.slice(0, MAX_ADVICE);
}

const MODE_KEY = "paper-mode-v1";
const HIDDEN_KEY = "paper-guides-hidden-v1";

export function loadMode(storage: Pick<Storage, "getItem">): Mode {
  try {
    return storage.getItem(MODE_KEY) === "beginner" ? "beginner" : "advanced";
  } catch {
    return "advanced";
  }
}

export function saveMode(storage: Pick<Storage, "setItem">, mode: Mode): void {
  try {
    storage.setItem(MODE_KEY, mode);
  } catch {
    // Without storage, the mode lasts until the page closes.
  }
}

/** Pages whose guide card the learner hid. */
export function loadHidden(storage: Pick<Storage, "getItem">): Set<string> {
  try {
    const saved: unknown = JSON.parse(storage.getItem(HIDDEN_KEY) ?? "[]");
    return new Set(
      Array.isArray(saved) ? saved.filter((page) => page in PAGE_GUIDES) : [],
    );
  } catch {
    return new Set();
  }
}

export function saveHidden(
  storage: Pick<Storage, "setItem">,
  hidden: Set<string>,
): void {
  try {
    storage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
  } catch {
    // Without storage, hidden cards come back next visit.
  }
}
