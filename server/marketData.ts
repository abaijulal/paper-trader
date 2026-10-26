import { get } from "node:https";

/** Chart timeframes, each mapped to the candle size and history length asked of Yahoo. */
export const TIMEFRAMES = {
  "1m": { interval: "1m", range: "1d" },
  "5m": { interval: "5m", range: "5d" },
  "15m": { interval: "15m", range: "5d" },
  "1h": { interval: "60m", range: "1mo" },
  "1D": { interval: "1d", range: "1y" },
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

const SYMBOL_PATTERN = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

export function readChartQuery(params: URLSearchParams): {
  symbol: string;
  timeframe: Timeframe;
} {
  const symbol = (params.get("symbol") ?? "").trim().toUpperCase();
  if (!SYMBOL_PATTERN.test(symbol)) {
    throw new ChartError(400, "Enter a ticker symbol, like AAPL.");
  }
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

export function parseChart(json: unknown, nowSeconds: number): ChartData {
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

  // The newest candle can lag the live price by a few seconds, so stretch it to match.
  const price = meta.regularMarketPrice;
  const latest = candles[candles.length - 1];
  if (latest) {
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
    previousClose: meta.chartPreviousClose ?? meta.previousClose ?? price,
    marketOpen:
      regular !== undefined &&
      nowSeconds >= regular.start &&
      nowSeconds < regular.end,
    candles,
  };
}

/** Node 16 has no fetch, so this uses https directly; it also works on Vercel. */
function fetchJson(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = get(
      url,
      { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => (text += chunk));
        response.on("end", () => {
          try {
            resolve(JSON.parse(text));
          } catch {
            reject(
              new Error(`Market data was not JSON (${response.statusCode})`),
            );
          }
        });
      },
    );
    request.setTimeout(8000, () => request.destroy(new Error("Timed out")));
    request.on("error", reject);
  });
}

export type JsonFetcher = (url: string) => Promise<unknown>;

function chartUrl(symbol: string, interval: string, range: string): string {
  return (
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?interval=${interval}&range=${range}`
  );
}

function errorResult(error: unknown): RouteResult {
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
    const json = await fetcher(chartUrl(symbol, interval, range));
    return { status: 200, body: parseChart(json, Date.now() / 1000) };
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
