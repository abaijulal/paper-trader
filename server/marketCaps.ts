import {
  ChartError,
  errorResult,
  type RouteResult,
  SYMBOL_PATTERN,
} from "./marketData.js";
import { fetchYahooWithCrumb } from "./options.js";

/** Company values in dollars by symbol: market value for stocks, total assets for funds. */
export type MarketCaps = Record<string, number>;

export const MAX_CAP_SYMBOLS = 100;

/** The symbols in ?symbols=AAPL,MSFT, upper-cased and checked, at most 100. */
export function readCapSymbols(params: URLSearchParams): string[] {
  const symbols = [
    ...new Set(
      (params.get("symbols") ?? "")
        .split(",")
        .map((symbol) => symbol.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  if (symbols.length === 0 || !symbols.every((s) => SYMBOL_PATTERN.test(s))) {
    throw new ChartError(400, "List ticker symbols, like AAPL,MSFT.");
  }
  if (symbols.length > MAX_CAP_SYMBOLS) {
    throw new ChartError(400, `Ask for at most ${MAX_CAP_SYMBOLS} symbols.`);
  }
  return symbols;
}

/** Reads Yahoo's v7 quote response: marketCap for stocks, netAssets for funds. */
export function parseMarketCaps(json: unknown): MarketCaps {
  const rows = (
    json as {
      quoteResponse?: {
        result?: Array<{
          symbol?: unknown;
          marketCap?: unknown;
          netAssets?: unknown;
        }>;
      };
    }
  )?.quoteResponse?.result;
  if (!Array.isArray(rows)) return {};
  const caps: MarketCaps = {};
  for (const row of rows) {
    const value =
      typeof row.marketCap === "number" ? row.marketCap : row.netAssets;
    if (typeof row.symbol === "string" && typeof value === "number") {
      if (value > 0) caps[row.symbol] = value;
    }
  }
  return caps;
}

/** Company values move slowly, so each is kept for six hours. */
const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: number | null }>();

/** GET /api/market-caps?symbols=AAPL,MSFT: each company's value in dollars. */
export async function handleMarketCapsRequest(
  params: URLSearchParams,
  fetcher: (url: string) => Promise<unknown> = fetchYahooWithCrumb,
  now = Date.now(),
): Promise<RouteResult> {
  try {
    const symbols = readCapSymbols(params);
    const missing = symbols.filter((symbol) => {
      const saved = cache.get(symbol);
      return !saved || now - saved.at >= CACHE_MS;
    });
    if (missing.length > 0) {
      const fresh = parseMarketCaps(
        await fetcher(
          `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${missing.map(encodeURIComponent).join(",")}&fields=marketCap,netAssets`,
        ),
      );
      for (const symbol of missing) {
        cache.set(symbol, { at: now, value: fresh[symbol] ?? null });
      }
    }
    const caps: MarketCaps = {};
    for (const symbol of symbols) {
      const value = cache.get(symbol)?.value;
      if (value) caps[symbol] = value;
    }
    return { status: 200, body: { caps } };
  } catch (error) {
    return errorResult(error);
  }
}
