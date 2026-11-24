import { fetchJson } from "./http.js";
import {
  type Candle,
  chartUrl,
  errorResult,
  type JsonFetcher,
  parseChart,
  readSymbol,
  type RouteResult,
} from "./marketData.js";
import { fetchYahooWithCrumb } from "./options.js";

/** How the stock moved the day the market first traded on one report. */
export interface EarningsMove {
  /** Seconds since 1970, when the report came out. */
  reportedAt: number;
  /** The YYYY-MM-DD of the first close after the report. */
  reactionDate: string;
  /** The close before the report and the first close after it. */
  before: number;
  after: number;
  /** The move as a fraction, e.g. -0.081 for −8.1%. */
  change: number;
}

export interface EarningsMoves {
  symbol: string;
  /** Newest first. */
  moves: EarningsMove[];
  /** The average size of the moves, ignoring direction; null with none. */
  averageAbs: number | null;
}

const newYork = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The New York date (YYYY-MM-DD) and minutes after midnight of a moment. */
function newYorkParts(seconds: number): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    newYork
      .formatToParts(seconds * 1000)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** A daily candle's date; its time is already exchange-local. */
const candleDate = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/**
 * The move each report caused. After the close (4 PM New York or later), it's
 * the next trading day's close against that day's close; before or during
 * market hours, it's that day's close against the day before. Reports without
 * candles on both sides are left out.
 */
export function earningsMoves(
  reportTimes: number[],
  candles: Candle[],
): EarningsMove[] {
  const days = candles.map((candle) => ({
    date: candleDate(candle),
    close: candle.close,
  }));
  const moves: EarningsMove[] = [];
  for (const reportedAt of [...new Set(reportTimes)].sort((a, b) => b - a)) {
    const { date, minutes } = newYorkParts(reportedAt);
    const afterClose = minutes >= 16 * 60;
    const reaction = days.findIndex((day) =>
      afterClose ? day.date > date : day.date >= date,
    );
    if (reaction <= 0) continue;
    const before = days[reaction - 1];
    // A gap of more than a week means the candles are missing that stretch.
    const gapDays =
      (Date.parse(days[reaction].date) - Date.parse(before.date)) / 86_400_000;
    if (gapDays > 7) continue;
    const after = days[reaction].close;
    moves.push({
      reportedAt,
      reactionDate: days[reaction].date,
      before: before.close,
      after,
      change: (after - before.close) / before.close,
    });
  }
  return moves;
}

/** Report times from Yahoo's quoteSummary "earnings" module (the last four). */
export function parseReportTimes(json: unknown, nowSeconds: number): number[] {
  const quarterly = (
    json as {
      quoteSummary?: {
        result?: Array<{
          earnings?: {
            earningsChart?: {
              quarterly?: Array<{ reportedDate?: { raw?: number } }>;
            };
          };
        }> | null;
      };
    }
  )?.quoteSummary?.result?.[0]?.earnings?.earningsChart?.quarterly;
  if (!Array.isArray(quarterly)) return [];
  return quarterly.flatMap((quarter) => {
    const time = quarter.reportedDate?.raw;
    return typeof time === "number" && time < nowSeconds ? [time] : [];
  });
}

const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; body: EarningsMoves }>();

/** GET /api/earnings-moves?symbol=NVDA: how the stock moved after its last reports. */
export async function handleEarningsMovesRequest(
  params: URLSearchParams,
  summaryFetcher: (url: string) => Promise<unknown> = fetchYahooWithCrumb,
  chartFetcher: JsonFetcher = fetchJson,
  now = Date.now(),
): Promise<RouteResult> {
  try {
    const symbol = readSymbol(params);
    const saved = cache.get(symbol);
    if (saved && now - saved.at < CACHE_MS) {
      return { status: 200, body: saved.body };
    }
    const [summary, chart] = await Promise.all([
      summaryFetcher(
        `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=earnings`,
      ),
      chartFetcher(chartUrl(symbol, "1d", "2y")),
    ]);
    const moves = earningsMoves(
      parseReportTimes(summary, now / 1000),
      parseChart(chart, now / 1000, false).candles,
    );
    const body: EarningsMoves = {
      symbol,
      moves,
      averageAbs:
        moves.length === 0
          ? null
          : moves.reduce((sum, move) => sum + Math.abs(move.change), 0) /
            moves.length,
    };
    cache.set(symbol, { at: now, body });
    return { status: 200, body };
  } catch (error) {
    return errorResult(error);
  }
}
