import type { SeriesMarker, UTCTimestamp } from "lightweight-charts";
import type { EconomicEvent } from "./economicCalendar";
import type { Candle, EarningsMove } from "./marketApi";

const EVENT_STYLE: Record<
  EconomicEvent["kind"],
  { text: string; color: string }
> = {
  fed: { text: "Fed", color: "#2962ff" },
  cpi: { text: "CPI", color: "#ff9800" },
  jobs: { text: "Jobs", color: "#b388ff" },
};

/** A candle's exchange-local date (its time is already shifted to the exchange's clock). */
const candleDay = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/** One flag's details, for the legend. */
export interface EventFlag {
  time: number;
  date: string;
  label: string;
}

/**
 * Flags for earnings reactions and Fed, CPI, and jobs days, each on the first
 * candle of its date (the daily candle on a 1D chart; the next trading day's
 * when the market was closed). Earnings sit above the
 * candles, colored by the move; economic events sit below. Dates outside the
 * candles get no flag.
 */
export function eventMarkers(
  candles: Candle[],
  earnings: EarningsMove[],
  events: EconomicEvent[],
): { markers: SeriesMarker<UTCTimestamp>[]; flags: EventFlag[] } {
  const firstOfDay = new Map<string, number>();
  for (const candle of candles) {
    const day = candleDay(candle);
    if (!firstOfDay.has(day)) firstOfDay.set(day, candle.time);
  }
  const days = [...firstOfDay.keys()];
  /**
   * The first candle on `date`, or, when the market was closed that day (a
   * report on a holiday), on the next trading day within 4 days.
   */
  const candleFor = (date: string): number | undefined => {
    if (days.length === 0 || date < days[0]) return undefined;
    const next = days.find((day) => day >= date);
    if (next === undefined) return undefined;
    const gap = (Date.parse(next) - Date.parse(date)) / 86_400_000;
    return gap <= 4 ? firstOfDay.get(next) : undefined;
  };
  const markers: SeriesMarker<UTCTimestamp>[] = [];
  const flags: EventFlag[] = [];
  for (const move of earnings) {
    const time = candleFor(move.reactionDate);
    if (time === undefined) continue;
    const sign = move.change >= 0 ? "+" : "−";
    const label = `E ${sign}${Math.abs(move.change * 100).toFixed(1)}%`;
    markers.push({
      time: time as UTCTimestamp,
      position: "aboveBar",
      shape: "square",
      color: move.change >= 0 ? "#26a69a" : "#ef5350",
      text: label,
    });
    flags.push({ time, date: move.reactionDate, label });
  }
  for (const event of events) {
    const time = candleFor(event.date);
    if (time === undefined) continue;
    const style = EVENT_STYLE[event.kind];
    markers.push({
      time: time as UTCTimestamp,
      position: "belowBar",
      shape: "circle",
      color: style.color,
      text: style.text,
      size: 0.6,
    });
    flags.push({ time, date: event.date, label: style.text });
  }
  const byTime = (a: { time: number }, b: { time: number }) =>
    (a.time as number) - (b.time as number);
  return { markers: markers.sort(byTime), flags: flags.sort(byTime) };
}
