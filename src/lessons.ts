/** Where a lesson's "Try it" button takes the learner. */
export type LessonPractice =
  { page: "home" } | { page: "trade"; symbol: string };

/** One short beginner lesson on the Start here page. */
export interface Lesson {
  id: string;
  title: string;
  /** A few short paragraphs, each readable at a glance. */
  paragraphs: string[];
  /** What to do after pressing Try it. */
  tryIt: string;
  practice: LessonPractice;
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
  },
];

const PROGRESS_KEY = "paper-lessons-done-v1";

/** The ids of finished lessons, or none if nothing is saved. */
export function loadProgress(storage: Pick<Storage, "getItem">): Set<string> {
  try {
    const saved: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "[]");
    if (!Array.isArray(saved)) return new Set();
    const known = new Set(LESSONS.map((lesson) => lesson.id));
    return new Set(saved.filter((id) => known.has(id)));
  } catch {
    return new Set();
  }
}

export function saveProgress(
  storage: Pick<Storage, "setItem">,
  done: Set<string>,
): void {
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify([...done]));
  } catch {
    // Without storage, progress lasts until the page closes.
  }
}

/** The first lesson not yet done, or undefined when all are. */
export function nextLesson(done: Set<string>): Lesson | undefined {
  return LESSONS.find((lesson) => !done.has(lesson.id));
}
