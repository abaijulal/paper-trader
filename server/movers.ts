import { fetchJson } from "./http.js";
import {
  errorResult,
  type JsonFetcher,
  type RouteResult,
} from "./marketData.js";

/** One stock on a movers list. */
export interface Mover {
  symbol: string;
  name: string;
  price: number;
  change: number;
  /** Today's move as a percent, e.g. -16.5 for -16.5%. */
  changePercent: number;
  volume: number;
  /** Shares traded on an average day over 3 months; null when unknown. */
  averageVolume: number | null;
  marketCap: number | null;
}

export interface MoverLists {
  gainers: Mover[];
  losers: Mover[];
  active: Mover[];
}

/** Yahoo's ready-made screens, by the list name the app uses. */
const SCREENS: Record<keyof MoverLists, string> = {
  gainers: "day_gainers",
  losers: "day_losers",
  active: "most_actives",
};

export const MOVERS_PER_LIST = 15;

interface YahooQuote {
  symbol?: string;
  shortName?: string;
  longName?: string;
  quoteType?: string;
  regularMarketPrice?: number;
  regularMarketChange?: number;
  regularMarketChangePercent?: number;
  regularMarketVolume?: number;
  averageDailyVolume3Month?: number;
  marketCap?: number;
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Turns one screen's results into movers, keeping only complete stock quotes. */
export function parseMovers(json: unknown): Mover[] {
  const quotes = (
    json as { finance?: { result?: Array<{ quotes?: YahooQuote[] }> } }
  )?.finance?.result?.[0]?.quotes;
  if (!Array.isArray(quotes)) throw new Error("Unexpected screener response");
  return quotes.flatMap((quote) =>
    quote.symbol &&
    quote.quoteType === "EQUITY" &&
    isNumber(quote.regularMarketPrice) &&
    isNumber(quote.regularMarketChange) &&
    isNumber(quote.regularMarketChangePercent) &&
    isNumber(quote.regularMarketVolume)
      ? [
          {
            symbol: quote.symbol,
            name: quote.shortName ?? quote.longName ?? quote.symbol,
            price: quote.regularMarketPrice,
            change: quote.regularMarketChange,
            changePercent: quote.regularMarketChangePercent,
            volume: quote.regularMarketVolume,
            averageVolume: isNumber(quote.averageDailyVolume3Month)
              ? quote.averageDailyVolume3Month
              : null,
            marketCap: isNumber(quote.marketCap) ? quote.marketCap : null,
          },
        ]
      : [],
  );
}

export const screenerUrl = (screen: string) =>
  `https://query2.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=${screen}&count=${MOVERS_PER_LIST}&formatted=false`;

/**
 * Today's biggest gainers, losers, and most traded US stocks. A list that
 * fails comes back empty rather than failing the others.
 */
export async function handleMoversRequest(
  fetcher: JsonFetcher = fetchJson,
): Promise<RouteResult> {
  try {
    const names = Object.keys(SCREENS) as (keyof MoverLists)[];
    const results = await Promise.allSettled(
      names.map(async (name) =>
        parseMovers(await fetcher(screenerUrl(SCREENS[name]))),
      ),
    );
    if (results.every((result) => result.status === "rejected")) {
      throw new Error("Every movers list failed");
    }
    const lists = Object.fromEntries(
      names.map((name, index) => {
        const result = results[index];
        return [name, result.status === "fulfilled" ? result.value : []];
      }),
    ) as unknown as MoverLists;
    return { status: 200, body: lists };
  } catch (error) {
    return errorResult(error);
  }
}
