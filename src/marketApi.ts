import type { ChartData, Quote, Timeframe } from "../server/marketData";
import type { TradeAnalysis } from "../server/analysis";
import type { EarningsMoves } from "../server/earningsMoves";
import type { MoverLists } from "../server/movers";
import type { StockInfo } from "../server/stockInfo";
import type { Headline, NewsScores } from "../server/news";
import type { EarningsDate } from "../server/earnings";
import type { OptionChain } from "../server/options";

export type { Candle, ChartData, Quote, Timeframe } from "../server/marketData";
export type { TradeAnalysis } from "../server/analysis";
export type { Headline, Mood, NewsScores } from "../server/news";
export type { EarningsMove, EarningsMoves } from "../server/earningsMoves";
export type { Mover, MoverLists } from "../server/movers";
export type { StockInfo } from "../server/stockInfo";
export type { OptionChain, OptionQuote } from "../server/options";
export type { EarningsDate, EarningsTiming } from "../server/earnings";

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  const body = (await response.json()) as T | { error: string };
  if (typeof body === "object" && body !== null && "error" in body) {
    throw new Error(body.error);
  }
  return body as T;
}

export function fetchChart(
  symbol: string,
  timeframe: Timeframe,
): Promise<ChartData> {
  return getJson(`/api/chart?${new URLSearchParams({ symbol, timeframe })}`);
}

export async function fetchQuotes(symbols: string[]): Promise<Quote[]> {
  const query = new URLSearchParams({ symbols: symbols.join(",") });
  return (await getJson<{ quotes: Quote[] }>(`/api/quotes?${query}`)).quotes;
}

/** Each stock's next earnings date; funds and stocks without one are left out. */
export async function fetchEarnings(
  symbols: string[],
): Promise<EarningsDate[]> {
  const query = new URLSearchParams({ symbols: symbols.join(",") });
  return (await getJson<{ earnings: EarningsDate[] }>(`/api/earnings?${query}`))
    .earnings;
}

export function fetchOptionChain(
  symbol: string,
  expiration?: number,
): Promise<OptionChain> {
  const query = new URLSearchParams({ symbol });
  if (expiration) query.set("date", String(expiration));
  return getJson(`/api/options?${query}`);
}

async function postJson<T>(path: string, request: object): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  let body: T | { error: string };
  try {
    body = await response.json();
  } catch {
    throw new Error("The app's server didn't answer. Is it running?");
  }
  if (typeof body === "object" && body !== null && "error" in body) {
    throw new Error(body.error);
  }
  return body as T;
}

export function analyzeTrades(request: object): Promise<TradeAnalysis> {
  return postJson("/api/analyze", request);
}

/** How a stock moved after its last few earnings reports. */
export function fetchEarningsMoves(symbol: string): Promise<EarningsMoves> {
  return getJson(`/api/earnings-moves?${new URLSearchParams({ symbol })}`);
}

/** Each company's value in dollars (total assets for a fund), for up to 100 symbols. */
export async function fetchMarketCaps(
  symbols: string[],
): Promise<Record<string, number>> {
  const { caps } = await getJson<{ caps: Record<string, number> }>(
    `/api/market-caps?${new URLSearchParams({ symbols: symbols.join(",") })}`,
  );
  return caps;
}

/** What a company or fund is, and its key numbers. */
export function fetchStockInfo(symbol: string): Promise<StockInfo> {
  return getJson(`/api/stock-info?${new URLSearchParams({ symbol })}`);
}

/** Today's biggest gainers, losers, and most traded stocks. */
export function fetchMovers(): Promise<MoverLists> {
  return getJson("/api/movers");
}

export async function fetchNews(symbols: string[]): Promise<Headline[]> {
  const query = new URLSearchParams({ symbols: symbols.join(",") });
  return (await getJson<{ headlines: Headline[] }>(`/api/news?${query}`))
    .headlines;
}

export async function scoreNews(
  headlines: Array<{ id: string; title: string }>,
): Promise<NewsScores> {
  return postJson("/api/score-news", { headlines });
}

/** Candles for replaying a past `date` (YYYY-MM-DD), plus a few days before it for context. */
export function fetchReplayChart(
  symbol: string,
  timeframe: Timeframe,
  date: string,
): Promise<ChartData> {
  return getJson(
    `/api/chart?${new URLSearchParams({ symbol, timeframe, date })}`,
  );
}
