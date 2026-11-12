import { newYorkToday } from "./dailyChart";
import { type EarningsDate, fetchEarnings } from "./marketApi";

/** How long a stock's earnings date is trusted before asking again. */
const CACHE_MS = 30 * 60 * 1000;
/** After a failed request, wait this long before asking again. */
const RETRY_MS = 60 * 1000;
/** The server answers up to 20 symbols at a time. */
const BATCH = 20;
/** The Home card and watchlist tags look this far ahead. */
export const UPCOMING_DAYS = 14;
/** The ticket warns this close to a report. */
export const WARN_DAYS = 7;

const cache = new Map<string, { at: number; date: EarningsDate | null }>();

/**
 * Loads the next earnings date for each symbol, asking the server only for
 * ones not fetched (or being fetched) in the last 30 minutes. A failed
 * request is tried again after a minute; what's already known is returned.
 */
export async function loadEarnings(
  symbols: readonly string[],
  now = Date.now(),
): Promise<Map<string, EarningsDate>> {
  const wanted = [...new Set(symbols)];
  const stale = wanted.filter(
    (symbol) => (cache.get(symbol)?.at ?? 0) < now - CACHE_MS,
  );
  // Mark them as being loaded, so calls in the meantime don't ask again.
  for (const symbol of stale) {
    cache.set(symbol, { at: now, date: cache.get(symbol)?.date ?? null });
  }
  for (let start = 0; start < stale.length; start += BATCH) {
    const batch = stale.slice(start, start + BATCH);
    try {
      const found = await fetchEarnings(batch);
      for (const symbol of batch) {
        cache.set(symbol, {
          at: now,
          date: found.find((date) => date.symbol === symbol) ?? null,
        });
      }
    } catch {
      // Try these again in a minute rather than on every redraw.
      for (const symbol of batch) {
        cache.set(symbol, {
          at: now - CACHE_MS + RETRY_MS,
          date: cache.get(symbol)?.date ?? null,
        });
      }
    }
  }
  const known = new Map<string, EarningsDate>();
  for (const symbol of wanted) {
    const date = cache.get(symbol)?.date;
    if (date) known.set(symbol, date);
  }
  return known;
}

/** The last loaded date for a symbol, without asking the server. */
export const cachedEarnings = (symbol: string) =>
  cache.get(symbol)?.date ?? null;

const dayNumber = (date: string) =>
  Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** Calendar days from today to the report, in New York (0 = today). */
export function daysUntil(date: EarningsDate, now: number): number {
  return Math.round(
    dayNumber(newYorkToday(date.time * 1000)) - dayNumber(newYorkToday(now)),
  );
}

export const relativeDay = (days: number) =>
  days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;

const dayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
});

const TIMING_TEXT = {
  "before-open": "before the open",
  "during-market": "during the day",
  "after-close": "after the close",
  unknown: "",
} as const;

/** "Tue, Nov 17 · after the close", or "Thu, Jan 28 (estimated)". */
export function whenText(date: EarningsDate): string {
  const day = dayFormat.format(new Date(date.time * 1000));
  if (date.estimated) return `${day} (estimated)`;
  const timing = TIMING_TEXT[date.timing];
  return timing ? `${day} · ${timing}` : day;
}

/** The order ticket's warning when a stock reports within a week, or null. */
export function earningsWarning(
  date: EarningsDate | null,
  now: number,
): string | null {
  if (!date) return null;
  const days = daysUntil(date, now);
  if (days < 0 || days > WARN_DAYS) return null;
  return `${date.symbol} reports earnings ${relativeDay(days)} (${whenText(date)}). Prices can jump 5–10% overnight on earnings, and a stop can't protect you from a gap.`;
}
