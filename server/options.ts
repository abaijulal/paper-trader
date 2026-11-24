import {
  type Greeks,
  historicalVolatility,
  optionGreeks,
  optionPrice,
  type OptionType,
  RISK_FREE_RATE,
} from "./blackScholes.js";
import { fetchJson, fetchText } from "./http.js";
import { hasExpired, yearsUntil } from "./optionDates.js";
import {
  ChartError,
  chartUrl,
  errorResult,
  type JsonFetcher,
  parseChart,
  readSymbol,
  type RouteResult,
} from "./marketData.js";

export interface OptionQuote {
  /** The standard contract name, e.g. AAPL261030C00350000. */
  contractSymbol: string;
  type: OptionType;
  strike: number;
  /** Expiration date as seconds since 1970 (midnight UTC of that day). */
  expiration: number;
  bid: number;
  ask: number;
  last: number;
  volume: number | null;
  openInterest: number | null;
  impliedVolatility: number | null;
  inTheMoney: boolean;
  greeks: Greeks | null;
}

export interface OptionChain {
  symbol: string;
  underlyingPrice: number;
  marketOpen: boolean;
  expirations: number[];
  expiration: number;
  calls: OptionQuote[];
  puts: OptionQuote[];
  /** "live" is Yahoo's real quotes; "estimated" is Black-Scholes from the stock's own volatility. */
  source: "live" | "estimated";
  /** True for a fund (Yahoo's ETF type), like SPY or QQQ; absent or false for a stock. */
  isFund?: boolean;
}

/** The standard (OCC) contract name: symbol, YYMMDD, C or P, strike × 1000 in 8 digits. */
export function contractSymbol(
  symbol: string,
  expiration: number,
  type: OptionType,
  strike: number,
): string {
  const date = new Date(expiration * 1000)
    .toISOString()
    .slice(2, 10)
    .replace(/-/g, "");
  const strikeCode = String(Math.round(strike * 1000)).padStart(8, "0");
  return `${symbol}${date}${type === "call" ? "C" : "P"}${strikeCode}`;
}

// ---------- Live chains from Yahoo ----------

interface YahooContract {
  contractSymbol: string;
  strike: number;
  lastPrice?: number;
  bid?: number;
  ask?: number;
  volume?: number;
  openInterest?: number;
  impliedVolatility?: number;
  inTheMoney?: boolean;
  expiration: number;
}

interface YahooOptions {
  optionChain?: {
    result?: Array<{
      underlyingSymbol: string;
      expirationDates?: number[];
      quote: {
        regularMarketPrice: number;
        marketState?: string;
        quoteType?: string;
      };
      options?: Array<{
        expirationDate: number;
        calls: YahooContract[];
        puts: YahooContract[];
      }>;
    }>;
  };
}

export function parseYahooChain(
  json: unknown,
  nowSeconds: number,
): OptionChain {
  const result = (json as YahooOptions).optionChain?.result?.[0];
  if (!result) {
    throw new ChartError(404, "No stock found with that symbol.");
  }
  const block = result.options?.[0];
  if (!block || !result.expirationDates?.length) {
    throw new ChartError(
      404,
      `${result.underlyingSymbol} has no listed options.`,
    );
  }
  const spot = result.quote.regularMarketPrice;
  const toQuote =
    (type: OptionType) =>
    (contract: YahooContract): OptionQuote => {
      const volatility = contract.impliedVolatility ?? 0;
      // Yahoo reports a near-zero volatility when it has no real estimate; skip Greeks then.
      const greeks =
        volatility >= 0.01
          ? optionGreeks({
              type,
              spot,
              strike: contract.strike,
              years: yearsUntil(contract.expiration, nowSeconds),
              volatility,
              rate: RISK_FREE_RATE,
            })
          : null;
      return {
        contractSymbol: contract.contractSymbol,
        type,
        strike: contract.strike,
        expiration: contract.expiration,
        bid: contract.bid ?? 0,
        ask: contract.ask ?? 0,
        last: contract.lastPrice ?? 0,
        volume: contract.volume ?? null,
        openInterest: contract.openInterest ?? null,
        impliedVolatility: volatility >= 0.01 ? volatility : null,
        inTheMoney:
          contract.inTheMoney ??
          (type === "call" ? spot > contract.strike : spot < contract.strike),
        greeks,
      };
    };
  return {
    symbol: result.underlyingSymbol,
    underlyingPrice: spot,
    marketOpen: result.quote.marketState === "REGULAR",
    expirations: result.expirationDates,
    expiration: block.expirationDate,
    calls: block.calls.map(toQuote("call")),
    puts: block.puts.map(toQuote("put")),
    source: "live",
    isFund: result.quote.quoteType === "ETF",
  };
}

interface YahooSession {
  cookie: string;
  crumb: string;
}

let session: Promise<YahooSession> | null = null;

/** Yahoo's options data needs a cookie and a matching "crumb" token, fetched once and reused. */
async function newSession(): Promise<YahooSession> {
  const landing = await fetchText("https://fc.yahoo.com");
  const cookie = landing.cookies
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
  if (!cookie) throw new Error("Yahoo sent no cookie");
  const crumb = await fetchText(
    "https://query2.finance.yahoo.com/v1/test/getcrumb",
    {
      Cookie: cookie,
    },
  );
  if (crumb.status !== 200 || !crumb.text || crumb.text.includes("<")) {
    throw new Error("Yahoo sent no crumb");
  }
  return { cookie, crumb: crumb.text.trim() };
}

/**
 * Fetches a Yahoo URL that needs the session cookie and crumb (options,
 * earnings dates), getting a fresh session and retrying once if it expired.
 */
export async function fetchYahooWithCrumb(url: string): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    session ??= newSession();
    let current: YahooSession;
    try {
      current = await session;
    } catch (error) {
      session = null;
      throw error;
    }
    const separator = url.includes("?") ? "&" : "?";
    const response = await fetchText(
      `${url}${separator}crumb=${encodeURIComponent(current.crumb)}`,
      { Cookie: current.cookie, Accept: "application/json" },
    );
    if (response.status === 401 || response.status === 403) {
      session = null; // The token expired; get a new one and try once more.
      continue;
    }
    return JSON.parse(response.text);
  }
  throw new Error("Yahoo refused the request");
}

function fetchYahooOptions(symbol: string, date?: number): Promise<unknown> {
  return fetchYahooWithCrumb(
    `https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}` +
      (date ? `?date=${date}` : ""),
  );
}

// ---------- Estimated chains (fallback) ----------

/** The next `count` Fridays (weekly expirations), as midnight UTC, skipping one that has closed. */
export function upcomingFridays(nowSeconds: number, count: number): number[] {
  const day = new Date(nowSeconds * 1000);
  day.setUTCHours(0, 0, 0, 0);
  day.setUTCDate(day.getUTCDate() + ((5 - day.getUTCDay() + 7) % 7));
  const fridays: number[] = [];
  while (fridays.length < count) {
    const expiration = day.getTime() / 1000;
    if (!hasExpired(expiration, nowSeconds)) fridays.push(expiration);
    day.setUTCDate(day.getUTCDate() + 7);
  }
  return fridays;
}

function strikeStep(spot: number): number {
  if (spot < 25) return 0.5;
  if (spot < 100) return 1;
  if (spot < 250) return 2.5;
  if (spot < 1000) return 5;
  return 10;
}

const roundCents = (value: number) => Math.round(value * 100) / 100;

export function estimatedChain(
  symbol: string,
  spot: number,
  volatility: number,
  nowSeconds: number,
  marketOpen: boolean,
  requested?: number,
): OptionChain {
  const expirations = upcomingFridays(nowSeconds, 8);
  const expiration =
    requested && expirations.includes(requested) ? requested : expirations[0];
  const years = yearsUntil(expiration, nowSeconds);
  const step = strikeStep(spot);
  const center = Math.round(spot / step) * step;
  const strikes: number[] = [];
  for (let offset = -15; offset <= 15; offset++) {
    const strike = roundCents(center + offset * step);
    if (strike > 0) strikes.push(strike);
  }
  const quotesFor = (type: OptionType): OptionQuote[] =>
    strikes.map((strike) => {
      const inputs = {
        type,
        spot,
        strike,
        years,
        volatility,
        rate: RISK_FREE_RATE,
      };
      const fair = optionPrice(inputs);
      const halfSpread = Math.max(0.01, fair * 0.02);
      return {
        contractSymbol: contractSymbol(symbol, expiration, type, strike),
        type,
        strike,
        expiration,
        bid: roundCents(Math.max(0, fair - halfSpread)),
        ask: roundCents(fair + halfSpread),
        last: roundCents(fair),
        volume: null,
        openInterest: null,
        impliedVolatility: volatility,
        inTheMoney: type === "call" ? spot > strike : spot < strike,
        greeks: optionGreeks(inputs),
      };
    });
  return {
    symbol,
    underlyingPrice: spot,
    marketOpen,
    expirations,
    expiration,
    calls: quotesFor("call"),
    puts: quotesFor("put"),
    source: "estimated",
  };
}

// ---------- Route ----------

export interface OptionsSources {
  yahooOptions: (symbol: string, date?: number) => Promise<unknown>;
  json: JsonFetcher;
}

const defaultSources: OptionsSources = {
  yahooOptions: fetchYahooOptions,
  json: fetchJson,
};

/** Real chains from Yahoo; if Yahoo is unreachable or refuses, estimated prices instead. */
export async function handleOptionsRequest(
  params: URLSearchParams,
  sources: OptionsSources = defaultSources,
): Promise<RouteResult> {
  try {
    const symbol = readSymbol(params);
    const dateParam = params.get("date");
    const date = dateParam ? Number(dateParam) : undefined;
    if (date !== undefined && !(Number.isInteger(date) && date > 0)) {
      throw new ChartError(400, "That expiration date isn't valid.");
    }
    const now = Date.now() / 1000;
    try {
      return {
        status: 200,
        body: parseYahooChain(await sources.yahooOptions(symbol, date), now),
      };
    } catch (error) {
      // A real answer like "no options for this symbol" is shown as is, not estimated.
      if (error instanceof ChartError) throw error;
    }
    const daily = parseChart(
      await sources.json(chartUrl(symbol, "1d", "1y")),
      now,
    );
    const volatility = historicalVolatility(
      daily.candles.map((candle) => candle.close),
    );
    return {
      status: 200,
      body: estimatedChain(
        daily.symbol,
        daily.price,
        volatility,
        now,
        daily.marketOpen,
        date,
      ),
    };
  } catch (error) {
    return errorResult(error);
  }
}
