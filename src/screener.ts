import type { Snapshot } from "./signals";

/** Popular stocks and funds the screener always checks, plus the watchlist. */
export const SCREENER_STOCKS = [
  "AAPL",
  "MSFT",
  "NVDA",
  "AMZN",
  "GOOGL",
  "META",
  "TSLA",
  "AVGO",
  "AMD",
  "NFLX",
  "ORCL",
  "CRM",
  "ADBE",
  "INTC",
  "QCOM",
  "JPM",
  "BAC",
  "GS",
  "V",
  "MA",
  "WMT",
  "COST",
  "HD",
  "NKE",
  "MCD",
  "SBUX",
  "KO",
  "PEP",
  "DIS",
  "BA",
  "CAT",
  "XOM",
  "CVX",
  "UNH",
  "JNJ",
  "PFE",
  "LLY",
  "SPY",
  "QQQ",
  "IWM",
];

export interface ScreenFilter {
  id: string;
  label: string;
  /** Filters that can't both be true, so ticking one unticks the other. */
  opposite?: string;
  test: (stock: Snapshot) => boolean;
}

export const SCREEN_FILTERS: ScreenFilter[] = [
  {
    id: "rsi-low",
    label: "RSI under 30 (oversold)",
    opposite: "rsi-high",
    test: (s) => s.rsi !== null && s.rsi < 30,
  },
  {
    id: "rsi-high",
    label: "RSI over 70 (overbought)",
    opposite: "rsi-low",
    test: (s) => s.rsi !== null && s.rsi > 70,
  },
  {
    id: "above-200",
    label: "Above its 200-day average",
    opposite: "below-200",
    test: (s) => s.versus200 !== null && s.versus200 > 0,
  },
  {
    id: "below-200",
    label: "Below its 200-day average",
    opposite: "above-200",
    test: (s) => s.versus200 !== null && s.versus200 < 0,
  },
  {
    id: "above-50",
    label: "Above its 50-day average",
    test: (s) => s.versus50 !== null && s.versus50 > 0,
  },
  {
    id: "volume",
    label: "Volume at least 2× normal",
    test: (s) => s.volumeRatio !== null && s.volumeRatio >= 2,
  },
  {
    id: "up",
    label: "Up 2% or more today",
    opposite: "down",
    test: (s) => s.change !== null && s.change >= 0.02,
  },
  {
    id: "down",
    label: "Down 2% or more today",
    opposite: "up",
    test: (s) => s.change !== null && s.change <= -0.02,
  },
  {
    id: "near-high",
    label: "Within 3% of its 52-week high",
    opposite: "near-low",
    test: (s) => s.fromHigh >= -0.03,
  },
  {
    id: "near-low",
    label: "Within 3% of its 52-week low",
    opposite: "near-high",
    test: (s) => s.fromLow <= 0.03,
  },
];

/** Stocks that pass every chosen filter (all of them when none are chosen). */
export function screen(stocks: Snapshot[], chosen: string[]): Snapshot[] {
  const filters = SCREEN_FILTERS.filter((filter) => chosen.includes(filter.id));
  return stocks.filter((stock) =>
    filters.every((filter) => filter.test(stock)),
  );
}

/** Ticks a filter, unticking its opposite; or unticks it. */
export function toggleFilter(chosen: string[], id: string): string[] {
  if (chosen.includes(id)) return chosen.filter((item) => item !== id);
  const opposite = SCREEN_FILTERS.find((filter) => filter.id === id)?.opposite;
  return [...chosen.filter((item) => item !== opposite), id];
}

export type SortKey =
  | "symbol"
  | "price"
  | "change"
  | "rsi"
  | "versus50"
  | "versus200"
  | "volumeRatio"
  | "fromHigh";

/** Sorts a copy; missing numbers always go last. */
export function sortStocks(
  stocks: Snapshot[],
  key: SortKey,
  descending: boolean,
): Snapshot[] {
  return [...stocks].sort((a, b) => {
    if (key === "symbol") {
      return descending
        ? b.symbol.localeCompare(a.symbol)
        : a.symbol.localeCompare(b.symbol);
    }
    const x = a[key];
    const y = b[key];
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return descending ? y - x : x - y;
  });
}
