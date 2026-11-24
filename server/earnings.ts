import {
  ChartError,
  errorResult,
  readQuoteSymbols,
  type RouteResult,
} from "./marketData.js";
import { fetchYahooWithCrumb } from "./options.js";

/** When in the day a company reports, in New York time. */
export type EarningsTiming =
  "before-open" | "during-market" | "after-close" | "unknown";

export interface EarningsDate {
  symbol: string;
  /** Seconds since 1970. */
  time: number;
  timing: EarningsTiming;
  /** True when the company hasn't confirmed the date yet. */
  estimated: boolean;
}

interface YahooQuote {
  symbol?: string;
  earningsTimestamp?: number;
  earningsTimestampStart?: number;
  isEarningsDateEstimate?: boolean;
}

const newYorkClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

const newYorkDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "2026-11-17": the New York calendar date, which sorts as text. */
const newYorkDate = (seconds: number) =>
  newYorkDay.format(new Date(seconds * 1000));

/** Before 9:30, after 4:00, or in between, New York time. Estimates have no real time. */
export function earningsTiming(
  time: number,
  estimated: boolean,
): EarningsTiming {
  if (estimated) return "unknown";
  const parts = newYorkClock.formatToParts(new Date(time * 1000));
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  const minutes = hour * 60 + minute;
  if (minutes < 9 * 60 + 30) return "before-open";
  if (minutes >= 16 * 60) return "after-close";
  return "during-market";
}

/**
 * Each stock's next earnings date from Yahoo's quote results. Yahoo gives the
 * latest report and the next expected one; the earliest still ahead (from
 * the start of today) wins. Funds and stocks with no date are left out.
 */
export function parseEarnings(
  json: unknown,
  nowSeconds: number,
): EarningsDate[] {
  const results = (json as { quoteResponse?: { result?: YahooQuote[] } })
    ?.quoteResponse?.result;
  if (!Array.isArray(results)) throw new Error("Unexpected quote response");
  // Today's report counts even after it has happened, until the day ends.
  const today = newYorkDate(nowSeconds);
  return results.flatMap((quote) => {
    if (!quote.symbol) return [];
    const ahead = [quote.earningsTimestamp, quote.earningsTimestampStart]
      .filter((time): time is number => typeof time === "number")
      .filter((time) => newYorkDate(time) >= today)
      .sort((a, b) => a - b);
    if (ahead.length === 0) return [];
    const time = ahead[0];
    // The estimate flag describes the next expected date, not a past report.
    const estimated =
      quote.isEarningsDateEstimate === true &&
      time === quote.earningsTimestampStart &&
      time !== quote.earningsTimestamp;
    return [
      {
        symbol: quote.symbol,
        time,
        timing: earningsTiming(time, estimated),
        estimated,
      },
    ];
  });
}

const CACHE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; date: EarningsDate | null }>();

/** GET /api/earnings?symbols=NVDA,WMT: each stock's next earnings date. */
export async function handleEarningsRequest(
  params: URLSearchParams,
  fetcher: (url: string) => Promise<unknown> = fetchYahooWithCrumb,
  now = Date.now(),
): Promise<RouteResult> {
  try {
    const symbols = readQuoteSymbols(params);
    const missing = symbols.filter(
      (symbol) => (cache.get(symbol)?.at ?? 0) < now - CACHE_MS,
    );
    if (missing.length > 0) {
      let found: EarningsDate[];
      try {
        found = parseEarnings(
          await fetcher(
            `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${missing.map(encodeURIComponent).join(",")}`,
          ),
          now / 1000,
        );
      } catch {
        throw new ChartError(502, "Couldn't load earnings dates. Retrying…");
      }
      for (const symbol of missing) {
        cache.set(symbol, {
          at: now,
          date: found.find((date) => date.symbol === symbol) ?? null,
        });
      }
    }
    const earnings = symbols.flatMap((symbol) => {
      const date = cache.get(symbol)?.date;
      return date ? [date] : [];
    });
    return { status: 200, body: { earnings } };
  } catch (error) {
    return errorResult(error);
  }
}
