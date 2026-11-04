import type { Candle } from "./marketApi";

/** A famous stretch of market history to trade through, one day at a time. */
export interface Scenario {
  id: string;
  title: string;
  symbol: string;
  /** First and last trading days of the run, YYYY-MM-DD. */
  start: string;
  end: string;
  /** A teaser shown before playing: what kind of market it is, not how it ends. */
  setup: string;
  /** What actually happened, shown at the end. */
  story: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "bear-2022",
    title: "The 2022 bear market",
    symbol: "SPY",
    start: "2022-01-03",
    end: "2022-10-14",
    setup:
      "January 2022. Stocks just finished a huge year, but inflation is the highest in 40 years and the Federal Reserve says it will raise interest rates.",
    story:
      "The Fed raised rates seven times in 2022, the fastest pace in decades. The S&P 500 fell about 25% from its January high to its October low, with sharp rallies along the way that fooled many buyers.",
  },
  {
    id: "nvda-2023",
    title: "NVIDIA's AI boom",
    symbol: "NVDA",
    start: "2023-01-03",
    end: "2023-06-30",
    setup:
      "January 2023. Chip stocks had a rough 2022. A chatbot called ChatGPT launched a month ago and everyone is talking about AI.",
    story:
      "AI demand exploded. In May, NVIDIA forecast sales far above what anyone expected and the stock jumped about 24% in one day. It nearly tripled in six months.",
  },
  {
    id: "meta-comeback",
    title: "Meta's comeback",
    symbol: "META",
    start: "2022-10-03",
    end: "2023-06-30",
    setup:
      "October 2022. Meta (Facebook) has lost about two thirds of its value. Investors hate its big spending on the metaverse.",
    story:
      'Meta cut costs, called 2023 its "year of efficiency," and reported better results. The stock more than tripled from its November 2022 low by mid-2023.',
  },
  {
    id: "tesla-rebound",
    title: "Tesla's rebound",
    symbol: "TSLA",
    start: "2022-12-01",
    end: "2023-07-31",
    setup:
      "December 2022. Tesla has been falling for months on worries about competition, price cuts, and its CEO's attention.",
    story:
      "Tesla hit a low in early January 2023, then more than doubled by July as price cuts boosted deliveries. Big swings in both directions along the way.",
  },
  {
    id: "election-2024",
    title: "The 2024 election rally",
    symbol: "SPY",
    start: "2024-10-01",
    end: "2024-12-31",
    setup:
      "October 2024. The US presidential election is weeks away and markets are near record highs, nervous about the result.",
    story:
      "Stocks jumped the day after the November 5 election and kept climbing into December, before a drop in mid-December when the Fed signaled fewer rate cuts ahead.",
  },
  {
    id: "tariffs-2025",
    title: "The April 2025 tariff shock",
    symbol: "SPY",
    start: "2025-03-03",
    end: "2025-05-30",
    setup:
      "March 2025. Stocks are near highs, but talk of big new tariffs on imports is growing.",
    story:
      "On April 2 the US announced sweeping tariffs, and the S&P 500 fell over 10% in two days. A week later a 90-day pause sparked one of the biggest one-day rallies ever, and stocks recovered most of the drop by May.",
  },
];

export const STARTING_CASH = 10_000;
/** Days of history shown before the run starts, for context. */
export const CONTEXT_DAYS = 30;

const dateOf = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/** Indexes of the run's first and last candles, or null if the data doesn't cover it. */
export function scenarioRange(
  candles: Candle[],
  scenario: Scenario,
): { first: number; last: number } | null {
  const first = candles.findIndex((candle) => dateOf(candle) >= scenario.start);
  let last = -1;
  candles.forEach((candle, index) => {
    if (dateOf(candle) <= scenario.end) last = index;
  });
  if (first < CONTEXT_DAYS || last <= first) return null;
  return { first, last };
}

export interface TimeTrade {
  /** Index of the candle it happened on (at that day's close). */
  index: number;
  side: "buy" | "sell";
  shares: number;
  price: number;
}

/** A run in progress, saved so leaving the page doesn't lose it. */
export interface Run {
  scenarioId: string;
  first: number;
  last: number;
  /** The day you're on: everything after it is hidden. */
  index: number;
  cash: number;
  shares: number;
  trades: TimeTrade[];
}

export function startRun(
  scenarioId: string,
  range: { first: number; last: number },
): Run {
  return {
    scenarioId,
    first: range.first,
    last: range.last,
    index: range.first,
    cash: STARTING_CASH,
    shares: 0,
    trades: [],
  };
}

export const isFinished = (run: Run) => run.index >= run.last;

/** Buys at today's close. Returns why it can't, or the new run. */
export function buy(run: Run, shares: number, price: number): Run | string {
  if (isFinished(run)) return "This run is over. Start a new one.";
  if (!Number.isInteger(shares) || shares < 1) {
    return "Type a whole number of shares, like 10.";
  }
  const cost = shares * price;
  if (cost > run.cash + 0.005) {
    return `That costs $${cost.toFixed(2)}, and you have $${run.cash.toFixed(2)}. You can afford ${Math.floor(run.cash / price)} shares.`;
  }
  return {
    ...run,
    cash: run.cash - cost,
    shares: run.shares + shares,
    trades: [...run.trades, { index: run.index, side: "buy", shares, price }],
  };
}

/** Sells at today's close. Returns why it can't, or the new run. */
export function sell(run: Run, shares: number, price: number): Run | string {
  if (isFinished(run)) return "This run is over. Start a new one.";
  if (!Number.isInteger(shares) || shares < 1) {
    return "Type a whole number of shares, like 10.";
  }
  if (shares > run.shares) {
    return run.shares
      ? `You only have ${run.shares} shares.`
      : "You don't own any shares yet.";
  }
  return {
    ...run,
    cash: run.cash + shares * price,
    shares: run.shares - shares,
    trades: [...run.trades, { index: run.index, side: "sell", shares, price }],
  };
}

/** Moves to the next trading day. */
export const nextDay = (run: Run): Run =>
  isFinished(run) ? run : { ...run, index: run.index + 1 };

/** Cash plus shares at today's close. */
export const runValue = (run: Run, candles: Candle[]) =>
  run.cash + run.shares * candles[run.index].close;

/** What $10,000 would be worth today if you'd bought on day one and held. */
export function buyAndHoldValue(run: Run, candles: Candle[]): number {
  const startPrice = candles[run.first].close;
  return (STARTING_CASH / startPrice) * candles[run.index].close;
}

export interface RunSummary {
  value: number;
  returnFraction: number;
  holdReturn: number;
  /** Positive when you beat buy-and-hold. */
  edge: number;
  trades: number;
  daysInMarket: number;
  totalDays: number;
}

export function summarizeRun(run: Run, candles: Candle[]): RunSummary {
  const value = runValue(run, candles);
  const hold = buyAndHoldValue(run, candles);
  // Count days you held shares by replaying trades.
  let held = 0;
  let shares = 0;
  for (let day = run.first; day < run.index; day++) {
    for (const trade of run.trades.filter((item) => item.index === day)) {
      shares += trade.side === "buy" ? trade.shares : -trade.shares;
    }
    if (shares > 0) held++;
  }
  return {
    value,
    returnFraction: value / STARTING_CASH - 1,
    holdReturn: hold / STARTING_CASH - 1,
    edge: (value - hold) / STARTING_CASH,
    trades: run.trades.length,
    daysInMarket: held,
    totalDays: run.index - run.first,
  };
}
