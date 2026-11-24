import { fetchJson } from "./http.js";

/** Chart timeframes, each mapped to the candle size and history length asked of Yahoo. */
export const TIMEFRAMES = {
  "1m": { interval: "1m", range: "1d" },
  "5m": { interval: "5m", range: "5d" },
  "15m": { interval: "15m", range: "5d" },
  "1h": { interval: "60m", range: "1mo" },
  "1D": { interval: "1d", range: "1y" },
  /** Five years of daily candles, for testing strategies on the Strategies page. */
  "5Y": { interval: "1d", range: "5y" },
  /** Ten years of daily candles, so the Time machine's oldest stretches keep a month of context. */
  "10Y": { interval: "1d", range: "10y" },
} as const;

export type Timeframe = keyof typeof TIMEFRAMES;

export interface Candle {
  /** Seconds since 1970, shifted to the exchange's local time so the chart shows market hours. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ChartData {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  previousClose: number;
  marketOpen: boolean;
  candles: Candle[];
}

export interface RouteResult {
  status: number;
  body: object;
}

export class ChartError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const SYMBOL_PATTERN = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

/** Reads and checks the `symbol` query parameter. */
export function readSymbol(params: URLSearchParams): string {
  const symbol = (params.get("symbol") ?? "").trim().toUpperCase();
  if (!SYMBOL_PATTERN.test(symbol)) {
    throw new ChartError(400, "Enter a ticker symbol, like AAPL.");
  }
  return symbol;
}

export function readChartQuery(params: URLSearchParams): {
  symbol: string;
  timeframe: Timeframe;
} {
  const symbol = readSymbol(params);
  const timeframe = params.get("timeframe") ?? "1m";
  if (!(timeframe in TIMEFRAMES)) {
    throw new ChartError(400, `Unknown timeframe "${timeframe}".`);
  }
  return { symbol, timeframe: timeframe as Timeframe };
}

/** The parts of Yahoo's chart response this app reads. */
interface YahooChart {
  chart?: {
    result?: Array<{
      meta: {
        symbol: string;
        longName?: string;
        shortName?: string;
        currency?: string;
        regularMarketPrice: number;
        chartPreviousClose?: number;
        previousClose?: number;
        gmtoffset: number;
        currentTradingPeriod?: { regular: { start: number; end: number } };
      };
      timestamp?: number[];
      indicators: {
        quote: Array<{
          open: Array<number | null>;
          high: Array<number | null>;
          low: Array<number | null>;
          close: Array<number | null>;
          volume: Array<number | null>;
        }>;
      };
    }> | null;
  };
}

/**
 * The last close of the trading day before the newest candle's day, or
 * undefined when every candle is from the same day. Candle times are on the
 * exchange's clock, so the date part is the trading day.
 */
export function previousSessionClose(candles: Candle[]): number | undefined {
  const day = (candle: Candle) =>
    new Date(candle.time * 1000).toISOString().slice(0, 10);
  const latest = candles[candles.length - 1];
  if (!latest) return undefined;
  for (let i = candles.length - 2; i >= 0; i--) {
    if (day(candles[i]) < day(latest)) return candles[i].close;
  }
  return undefined;
}

/**
 * Puts the newest candle on the same time grid as the rest. Yahoo stamps the
 * candle still in progress with the current second (13:56:43 instead of
 * 13:56:00), so every refresh looked like a brand-new candle and the chart
 * filled with flat one-price dashes. The step is the smallest gap between
 * the earlier candles (60 seconds for 1m, a day for daily); a newest candle
 * that falls inside the previous one's span is folded into it.
 */
export function alignNewest(candles: Candle[]): void {
  if (candles.length < 3) return;
  let step = Infinity;
  for (
    let index = Math.max(1, candles.length - 30);
    index < candles.length - 1;
    index++
  ) {
    const gap = candles[index].time - candles[index - 1].time;
    if (gap > 0) step = Math.min(step, gap);
  }
  if (!Number.isFinite(step)) return;
  const newest = candles[candles.length - 1];
  const before = candles[candles.length - 2];
  const offset = newest.time - before.time;
  if (offset % step === 0) return;
  const steps = Math.floor(offset / step);
  if (steps >= 1) {
    newest.time = before.time + steps * step;
    return;
  }
  // Still inside the previous candle's span: it's that candle, live.
  before.high = Math.max(before.high, newest.high);
  before.low = Math.min(before.low, newest.low);
  before.close = newest.close;
  before.volume = Math.max(before.volume, newest.volume);
  candles.pop();
}

/** `live` stretches the newest candle to the current price; past-day (replay) charts leave candles as traded. */
export function parseChart(
  json: unknown,
  nowSeconds: number,
  live = true,
): ChartData {
  const result = (json as YahooChart).chart?.result?.[0];
  if (!result) {
    throw new ChartError(404, "No stock found with that symbol.");
  }
  const { meta } = result;
  const quote = result.indicators.quote[0];
  const candles: Candle[] = [];
  (result.timestamp ?? []).forEach((timestamp, index) => {
    const open = quote.open[index];
    const high = quote.high[index];
    const low = quote.low[index];
    const close = quote.close[index];
    // Yahoo leaves gaps as nulls when no trade happened in a candle.
    if (open === null || high === null || low === null || close === null) {
      return;
    }
    candles.push({
      time: timestamp + meta.gmtoffset,
      open,
      high,
      low,
      close,
      volume: quote.volume[index] ?? 0,
    });
  });

  alignNewest(candles);

  // The newest candle can lag the live price by a few seconds, so stretch it to match.
  const price = meta.regularMarketPrice;
  const latest = candles[candles.length - 1];
  if (latest && live) {
    latest.close = price;
    latest.high = Math.max(latest.high, price);
    latest.low = Math.min(latest.low, price);
  }

  const regular = meta.currentTradingPeriod?.regular;
  return {
    symbol: meta.symbol,
    name: meta.longName ?? meta.shortName ?? meta.symbol,
    currency: meta.currency ?? "USD",
    price,
    // "Today's change" is against the last trading day's close. Yahoo's
    // chartPreviousClose is the close before the chart's whole range, which
    // for 5 days or a year of candles is days or months ago, so use the
    // candles when they reach back past today.
    previousClose:
      previousSessionClose(candles) ??
      meta.chartPreviousClose ??
      meta.previousClose ??
      price,
    marketOpen:
      regular !== undefined &&
      nowSeconds >= regular.start &&
      nowSeconds < regular.end,
    candles,
  };
}

export type JsonFetcher = (url: string) => Promise<unknown>;

/** Yahoo's chart URL for a recent `range` ("1d", "1y"…) or, for replay, a span of past days. */
export function chartUrl(
  symbol: string,
  interval: string,
  range: string | { period1: number; period2: number },
): string {
  const span =
    typeof range === "string"
      ? `range=${range}`
      : `period1=${range.period1}&period2=${range.period2}`;
  return (
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?interval=${interval}&${span}`
  );
}

/** How far back Yahoo keeps each candle size, in days (it says 30 and 60; one less leaves a margin). */
export const REPLAY_DAYS: Partial<Record<Timeframe, number>> = {
  "1m": 29,
  "5m": 59,
  "15m": 59,
};

/**
 * For replay: the span to fetch for a past `date` (YYYY-MM-DD), starting a few days earlier
 * so the chart has the previous session for context. Null when no date was asked for.
 */
export function readReplaySpan(
  params: URLSearchParams,
  timeframe: Timeframe,
  nowSeconds: number,
): { period1: number; period2: number } | null {
  const date = params.get("date");
  if (date === null) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new ChartError(400, "Pick a date like 2026-10-23.");
  const limit = REPLAY_DAYS[timeframe];
  if (limit === undefined) {
    throw new ChartError(400, "Replay works with 1m, 5m, or 15m candles.");
  }
  const dayStart =
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 1000;
  if (Number.isNaN(dayStart) || dayStart > nowSeconds) {
    throw new ChartError(400, "Pick a day in the past.");
  }
  if (nowSeconds - dayStart > limit * 86400) {
    throw new ChartError(
      400,
      `${timeframe} candles only go back ${limit + 1} days. Pick a more recent day or bigger candles.`,
    );
  }
  return {
    period1: dayStart - 4 * 86400,
    period2: dayStart + 86400 + 6 * 3600,
  };
}

export function errorResult(error: unknown): RouteResult {
  if (error instanceof ChartError) {
    return { status: error.status, body: { error: error.message } };
  }
  return {
    status: 502,
    body: { error: "Couldn't reach the market data service. Retrying…" },
  };
}

export async function handleChartRequest(
  params: URLSearchParams,
  fetcher: JsonFetcher = fetchJson,
): Promise<RouteResult> {
  try {
    const { symbol, timeframe } = readChartQuery(params);
    const { interval, range } = TIMEFRAMES[timeframe];
    const now = Date.now() / 1000;
    const replaySpan = readReplaySpan(params, timeframe, now);
    const json = await fetcher(chartUrl(symbol, interval, replaySpan ?? range));
    return { status: 200, body: parseChart(json, now, replaySpan === null) };
  } catch (error) {
    return errorResult(error);
  }
}

export type Quote = Omit<ChartData, "candles">;

export const MAX_QUOTE_SYMBOLS = 20;

export function readQuoteSymbols(params: URLSearchParams): string[] {
  const symbols = (params.get("symbols") ?? "")
    .split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
  if (symbols.length === 0 || symbols.length > MAX_QUOTE_SYMBOLS) {
    throw new ChartError(400, `Ask for 1 to ${MAX_QUOTE_SYMBOLS} symbols.`);
  }
  const invalid = symbols.find((symbol) => !SYMBOL_PATTERN.test(symbol));
  if (invalid) {
    throw new ChartError(400, `"${invalid}" isn't a ticker symbol.`);
  }
  return [...new Set(symbols)];
}

/** Live prices for several symbols at once. Symbols that fail are left out rather than failing the rest. */
export async function handleQuotesRequest(
  params: URLSearchParams,
  fetcher: JsonFetcher = fetchJson,
): Promise<RouteResult> {
  try {
    const symbols = readQuoteSymbols(params);
    const now = Date.now() / 1000;
    const results = await Promise.allSettled(
      symbols.map(async (symbol) => {
        const { candles: _candles, ...quote } = parseChart(
          await fetcher(chartUrl(symbol, "1d", "1d")),
          now,
        );
        return quote;
      }),
    );
    const quotes = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    if (quotes.length === 0) {
      throw new Error("Every quote failed");
    }
    return { status: 200, body: { quotes } };
  } catch (error) {
    return errorResult(error);
  }
}
