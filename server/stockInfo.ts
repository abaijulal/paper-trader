import {
  ChartError,
  errorResult,
  readSymbol,
  type RouteResult,
} from "./marketData.js";
import { fetchYahooWithCrumb } from "./options.js";

/** What a company (or fund) is, and its key numbers. Missing facts are null. */
export interface StockInfo {
  symbol: string;
  name: string;
  /** "Stock", "Fund", or another Yahoo quote type in plain words. */
  kind: string;
  sector: string | null;
  industry: string | null;
  /** Up to about 600 characters of Yahoo's description. */
  summary: string | null;
  /** Only https links are kept. */
  website: string | null;
  employees: number | null;
  /** City and country of the headquarters, e.g. "Cupertino, United States". */
  place: string | null;
  /** Company value, or a fund's total assets. */
  marketCap: number | null;
  /** True when `marketCap` is a fund's total assets. */
  isFundAssets: boolean;
  trailingPE: number | null;
  forwardPE: number | null;
  /** Yearly dividend as a fraction of the price, e.g. 0.0031 for 0.31%. */
  dividendYield: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  averageVolume: number | null;
  /** How much it tends to move with the market; 1 moves like the S&P 500. */
  beta: number | null;
  /** Share of tradable shares sold short, as a fraction. */
  shortPercentOfFloat: number | null;
}

type YahooValue = { raw?: number } | number | undefined | null;
type Module = Record<string, YahooValue | string | undefined>;

const numberOf = (value: unknown): number | null => {
  const raw =
    typeof value === "object" && value !== null
      ? (value as { raw?: unknown }).raw
      : value;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
};

const textOf = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const KINDS: Record<string, string> = {
  EQUITY: "Stock",
  ETF: "Fund",
  MUTUALFUND: "Mutual fund",
  INDEX: "Index",
};

const SUMMARY_LIMIT = 600;

/** Cuts a long description at a sentence (or word) near the limit. */
export function shorten(text: string, limit = SUMMARY_LIMIT): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const sentence = cut.lastIndexOf(". ");
  if (sentence > limit / 2) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** Turns a quoteSummary reply into StockInfo. Throws a 404 for a ticker Yahoo doesn't know. */
export function parseStockInfo(json: unknown, symbol: string): StockInfo {
  const summary = (
    json as {
      quoteSummary?: {
        result?: Record<string, Module>[] | null;
        error?: { code?: string } | null;
      };
    }
  )?.quoteSummary;
  const result = summary?.result?.[0];
  if (!result) {
    if (summary?.error?.code === "Not Found") {
      throw new ChartError(404, `No company found for ${symbol}.`);
    }
    throw new Error("Unexpected quoteSummary response");
  }
  const profile = result.assetProfile ?? {};
  const detail = result.summaryDetail ?? {};
  const price = result.price ?? {};
  const stats = result.defaultKeyStatistics ?? {};
  const quoteType = textOf(price.quoteType) ?? "";
  const website = textOf(profile.website);
  const totalAssets = numberOf(detail.totalAssets);
  const marketCap = numberOf(detail.marketCap) ?? numberOf(price.marketCap);
  const description = textOf(profile.longBusinessSummary);
  return {
    symbol,
    name: textOf(price.longName) ?? textOf(price.shortName) ?? symbol,
    kind: KINDS[quoteType] ?? (quoteType ? quoteType.toLowerCase() : "Stock"),
    sector: textOf(profile.sector),
    industry: textOf(profile.industry),
    summary: description ? shorten(description) : null,
    website: website?.startsWith("https://") ? website : null,
    employees: numberOf(profile.fullTimeEmployees),
    place:
      [textOf(profile.city), textOf(profile.country)]
        .filter(Boolean)
        .join(", ") || null,
    marketCap: marketCap ?? totalAssets,
    isFundAssets: marketCap === null && totalAssets !== null,
    trailingPE: numberOf(detail.trailingPE),
    forwardPE: numberOf(detail.forwardPE),
    dividendYield: numberOf(detail.dividendYield) ?? numberOf(detail.yield),
    fiftyTwoWeekHigh: numberOf(detail.fiftyTwoWeekHigh),
    fiftyTwoWeekLow: numberOf(detail.fiftyTwoWeekLow),
    averageVolume: numberOf(detail.averageVolume),
    beta: numberOf(detail.beta) ?? numberOf(stats.beta),
    shortPercentOfFloat: numberOf(stats.shortPercentOfFloat),
  };
}

const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; info: StockInfo }>();

/** GET /api/stock-info?symbol=AAPL: the company profile and key numbers. */
export async function handleStockInfoRequest(
  params: URLSearchParams,
  fetcher: (url: string) => Promise<unknown> = fetchYahooWithCrumb,
  now = Date.now(),
): Promise<RouteResult> {
  try {
    const symbol = readSymbol(params);
    const saved = cache.get(symbol);
    if (saved && now - saved.at < CACHE_MS) {
      return { status: 200, body: saved.info };
    }
    const info = parseStockInfo(
      await fetcher(
        `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=assetProfile,summaryDetail,price,defaultKeyStatistics`,
      ),
      symbol,
    );
    cache.set(symbol, { at: now, info });
    return { status: 200, body: info };
  } catch (error) {
    return errorResult(error);
  }
}
