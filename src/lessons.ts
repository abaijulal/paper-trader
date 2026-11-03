import type { Account, PendingOrder, Trade } from "./portfolio";
import { type ClosedTrade, closedTrades } from "./tradeStats";

/** Where a lesson's "Try it" button takes the learner. */
export type LessonPractice =
  { page: "home" } | { page: "trade"; symbol: string };

/** What the learner has done in the paper account since starting the lessons. */
export interface Activity {
  /** Stock trades only (no options), newest first. */
  trades: Trade[];
  /** Those trades paired up into round trips. */
  closed: ClosedTrade[];
  orders: PendingOrder[];
}

/** One short beginner lesson on the Start here page. */
export interface Lesson {
  id: string;
  title: string;
  /** A few short paragraphs, each readable at a glance. */
  paragraphs: string[];
  /** What to do after pressing Try it. */
  tryIt: string;
  practice: LessonPractice;
  /**
   * For lessons about trading: done when the account shows the learner did
   * it, not when they press Try it. Lessons without one finish on Try it.
   */
  check?: { doneWhen: (activity: Activity) => boolean; hint: string };
}

/** Opening trades (a buy, or a sell that starts a short) with a stop loss set. */
function tradesWithStop(activity: Activity): number {
  return activity.trades.filter(
    (trade) => trade.realizedPnl === undefined && trade.stopLoss !== undefined,
  ).length;
}

/**
 * From the 11/3 group feedback: a beginners tab so new traders aren't
 * overwhelmed. One idea per lesson, in the order a beginner needs them.
 */
export const LESSONS: Lesson[] = [
  {
    id: "paper-trading",
    title: "What paper trading is",
    paragraphs: [
      "Paper trading means practicing with pretend money. You start with $100,000 that isn't real, so you can't lose anything here.",
      "The prices are real, though. They come from the actual stock market, so what you learn carries over to real trading.",
      "Your account value goes up when the stocks you own go up, and down when they fall.",
    ],
    tryIt:
      "Look at the top of the Home page. Account value should say about $100,000 if you haven't traded yet.",
    practice: { page: "home" },
  },
  {
    id: "tickers",
    title: "Stocks and tickers",
    paragraphs: [
      "A share of stock is a tiny piece of a company. If the company does well, the share usually becomes worth more.",
      "Each stock has a short code called a ticker: AAPL is Apple, TSLA is Tesla, MSFT is Microsoft. You type it in the search box at the top.",
      "A good first pick is SPY. It follows the 500 biggest US companies at once, so it moves more calmly than a single company.",
    ],
    tryIt:
      "SPY's chart opens. Each bar is a candle: green means the price went up during that time, red means it went down.",
    practice: { page: "trade", symbol: "SPY" },
  },
  {
    id: "first-trade",
    title: "Your first trade",
    paragraphs: [
      "Buying a stock means you own it. You make money if you later sell it for more than you paid.",
      "The simplest order is a market order: it buys right away at today's price.",
      "When you sell, the difference between what you paid and what you sold for is your profit or loss.",
    ],
    tryIt:
      "On the order ticket, leave Market selected, type 1 in Shares, and press Buy. A notice pops up and SPY appears under your positions. Then press Sell to close it.",
    practice: { page: "trade", symbol: "SPY" },
    check: {
      doneWhen: (activity) => activity.closed.length > 0,
      hint: "Checks off once you've bought a stock and sold it.",
    },
  },
  {
    id: "limit-orders",
    title: "Limit orders: pick your price",
    paragraphs: [
      "A market order takes whatever the price is right now. A limit order waits until the price reaches a number you choose.",
      "For example, if SPY is at $500 and you only want it at $495, a limit buy at $495 waits. If the price never drops that far, nothing happens.",
      "Limit orders help you avoid paying more than you planned.",
    ],
    tryIt:
      "On the order ticket, press Limit, type a Limit price a little below the current price, and press Buy. The order waits under Open orders, where you can cancel it.",
    practice: { page: "trade", symbol: "SPY" },
    check: {
      doneWhen: (activity) =>
        activity.orders.length > 0 ||
        activity.trades.some((trade) => trade.trigger === "limit"),
      hint: "Checks off once you've placed a limit order.",
    },
  },
  {
    id: "stops-and-targets",
    title: "Stop loss and take profit",
    paragraphs: [
      "Before you buy, decide when you'll get out. Traders do this so one bad trade can't hurt them much.",
      "A stop loss sells for you if the price falls to a level you set. It caps how much you can lose.",
      "A take profit sells for you if the price rises to a level you set. It locks in a gain.",
    ],
    tryIt:
      "Before pressing Buy, open Exit plan & setup on the order ticket and fill in Stop loss a little below the price and Take profit a little above it. After you buy, a red Stop line and a green Target line show on the chart.",
    practice: { page: "trade", symbol: "SPY" },
    check: {
      doneWhen: (activity) => tradesWithStop(activity) > 0,
      hint: "Checks off once you've bought with a stop loss set.",
    },
  },
];

/** A practice goal on the Start here page, counted from real trades. */
export interface Challenge {
  id: string;
  title: string;
  /** Why it's worth doing, in a sentence. */
  why: string;
  goal: number;
  count: (activity: Activity) => number;
}

export const CHALLENGES: Challenge[] = [
  {
    id: "five-stops",
    title: "Make 5 trades with a stop loss",
    why: "Setting a stop every time is the habit that keeps one bad trade from hurting you much.",
    goal: 5,
    count: tradesWithStop,
  },
  {
    id: "hit-target",
    title: "Close a trade at your take-profit target",
    why: "Planning your exit and letting the app take the gain for you.",
    goal: 1,
    count: (activity) =>
      activity.closed.filter((trade) => trade.exit === "target").length,
  },
  {
    id: "three-stocks",
    title: "Trade 3 different stocks",
    why: "Different stocks move differently; SPY is calm, TSLA swings a lot.",
    goal: 3,
    count: (activity) =>
      new Set(activity.trades.map((trade) => trade.symbol)).size,
  },
  {
    id: "hold-a-day",
    title: "Hold a trade for at least a day",
    why: "Not every trade has to be quick. Watch how a stock moves overnight.",
    goal: 1,
    count: (activity) =>
      activity.closed.filter((trade) => trade.holdMinutes >= 24 * 60).length,
  },
  {
    id: "three-wins",
    title: "Win 3 trades",
    why: "Sell for more than you paid three times. Analysis shows what your winners have in common.",
    goal: 3,
    count: (activity) =>
      activity.closed.filter((trade) => trade.pnl > 0).length,
  },
];

/** The learner's progress through lessons and challenges. */
export interface Progress {
  /** Ids of finished lessons and challenges. */
  done: Set<string>;
  /** Only trades from this time on count (set by Start over), in ms since 1970. */
  since: number;
}

const PROGRESS_KEY = "paper-lessons-done-v1";
const KNOWN_IDS = new Set([
  ...LESSONS.map((lesson) => lesson.id),
  ...CHALLENGES.map((challenge) => challenge.id),
]);

export function loadProgress(storage: Pick<Storage, "getItem">): Progress {
  try {
    const saved: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "[]");
    // The first version saved only the list of finished lesson ids.
    const record = Array.isArray(saved) ? { done: saved, since: 0 } : saved;
    if (typeof record !== "object" || record === null) throw new Error();
    const { done, since } = record as { done?: unknown; since?: unknown };
    return {
      done: new Set(
        Array.isArray(done) ? done.filter((id) => KNOWN_IDS.has(id)) : [],
      ),
      since: typeof since === "number" && since > 0 ? since : 0,
    };
  } catch {
    return { done: new Set(), since: 0 };
  }
}

export function saveProgress(
  storage: Pick<Storage, "setItem">,
  progress: Progress,
): void {
  try {
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ done: [...progress.done], since: progress.since }),
    );
  } catch {
    // Without storage, progress lasts until the page closes.
  }
}

/** The stock trades and orders made since `since`. */
export function activitySince(account: Account, since: number): Activity {
  const trades = account.trades.filter(
    (trade) => trade.contract === undefined && trade.time >= since,
  );
  return {
    trades,
    closed: closedTrades(trades),
    orders: account.orders.filter((order) => order.createdAt >= since),
  };
}

/** How far along a challenge is, capped at its goal. */
export function challengeCount(
  challenge: Challenge,
  activity: Activity,
): number {
  return Math.min(challenge.goal, challenge.count(activity));
}

/**
 * Marks lessons and challenges the activity shows are done, and returns the
 * ones that just finished. Finished ones stay finished, even if the account
 * is reset.
 */
export function checkProgress(
  progress: Progress,
  activity: Activity,
): (Lesson | Challenge)[] {
  const finished = [
    ...LESSONS.filter((lesson) => lesson.check?.doneWhen(activity)),
    ...CHALLENGES.filter(
      (challenge) => challengeCount(challenge, activity) >= challenge.goal,
    ),
  ].filter((item) => !progress.done.has(item.id));
  finished.forEach((item) => progress.done.add(item.id));
  return finished;
}

/** The first lesson not yet done, or undefined when all are. */
export function nextLesson(done: Set<string>): Lesson | undefined {
  return LESSONS.find((lesson) => !done.has(lesson.id));
}
