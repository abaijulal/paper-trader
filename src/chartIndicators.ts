import type {
  IChartApi,
  ISeriesApi,
  LineData,
  HistogramData,
  SeriesMarker,
  SeriesType,
  UTCTimestamp,
} from "lightweight-charts";
import { bollinger, ema, macd, rsi, sma, vwap } from "./indicators";
import type { Candle } from "./marketApi";
import { eventMarkers } from "./chartEvents";
import { ECONOMIC_EVENTS } from "./economicCalendar";
import type { EarningsMove } from "./marketApi";
import { findPatterns } from "./patterns";
import { volumeProfile } from "./volumeProfile";
import { VolumeProfileOverlay } from "./volumeProfileOverlay";

export type IndicatorId =
  | "sma20"
  | "sma50"
  | "sma200"
  | "ema9"
  | "ema21"
  | "bollinger"
  | "vwap"
  | "rsi"
  | "macd"
  | "patterns"
  | "events"
  | "volumeProfile";

export const INDICATORS: Array<{
  id: IndicatorId;
  name: string;
  about: string;
}> = [
  { id: "sma20", name: "SMA 20", about: "Average of the last 20 candles" },
  { id: "sma50", name: "SMA 50", about: "Medium-term trend" },
  { id: "sma200", name: "SMA 200", about: "Long-term trend" },
  { id: "ema9", name: "EMA 9", about: "Fast average, favors recent candles" },
  { id: "ema21", name: "EMA 21", about: "Day traders' trend line" },
  {
    id: "bollinger",
    name: "Bollinger Bands",
    about: "How far price usually swings",
  },
  { id: "vwap", name: "VWAP", about: "Average price paid today (intraday)" },
  { id: "rsi", name: "RSI 14", about: "Over 70 overbought, under 30 oversold" },
  { id: "macd", name: "MACD", about: "Momentum: line vs signal" },
  {
    id: "patterns",
    name: "Candle patterns",
    about: "Labels 17 patterns: hammers, engulfing, stars, harami, and more",
  },
  {
    id: "events",
    name: "Earnings & events",
    about: "Flags past earnings (E) and Fed, CPI, and jobs days",
  },
  {
    id: "volumeProfile",
    name: "Volume profile",
    about: "Shares traded at each price, for the candles in view",
  },
];

const COLORS: Record<string, string> = {
  sma20: "#f0b90b",
  sma50: "#2962ff",
  sma200: "#e91e63",
  ema9: "#00bcd4",
  ema21: "#ff9800",
  bollinger: "#9c27b0",
  vwap: "#4caf50",
  rsi: "#b388ff",
  macd: "#2962ff",
  signal: "#ff9800",
  patterns: "#787b86",
  volumeProfile: "#f0b90b",
  events: "#ff9800",
};

/** How many of the newest patterns get a text label on the chart. */
const LABELED_PATTERNS = 8;

/**
 * A short chart label: the arrow's color already says bullish or bearish,
 * so "Bullish engulfing" becomes "Engulfing".
 */
export function shortPatternName(name: string): string {
  return name
    .replace(/^(Bullish|Bearish) /, "")
    .replace(/^Three white soldiers$/, "3 soldiers")
    .replace(/^Three black crows$/, "3 crows")
    .replace(/^(\w)/, (letter) => letter.toUpperCase());
}

const PATTERN_COLORS = {
  bullish: "#26a69a",
  bearish: "#ef5350",
  neutral: "#b2b5be",
};

/** The share of the chart's height each lower panel (RSI, MACD) takes. */
const PANEL_HEIGHT = 0.2;

export interface LegendEntry {
  name: string;
  color: string;
  value: string;
}

type Series = ISeriesApi<SeriesType>;

/** Moving averages, bands, RSI, and MACD drawn on (and below) the candlestick chart. */
export function createIndicatorLayer(
  chart: IChartApi,
  candleSeries: ISeriesApi<"Candlestick">,
  volumeSeries: ISeriesApi<"Histogram">,
) {
  let enabled: IndicatorId[] = [];
  let candles: Candle[] = [];
  const drawn = new Map<IndicatorId, Series[]>();
  const profile = new VolumeProfileOverlay(() => candles);
  /** The shown stock's past earnings reactions, for the event flags. */
  let earnings: EarningsMove[] = [];
  let profileShown = false;

  const line = (color: string, priceScaleId?: string, width: 1 | 2 = 2) =>
    chart.addLineSeries({
      color,
      lineWidth: width,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      ...(priceScaleId ? { priceScaleId } : {}),
    });

  function create(id: IndicatorId): Series[] {
    // Patterns are markers on the candles and the volume profile is drawn
    // behind them, so neither is a series of its own.
    if (id === "patterns" || id === "volumeProfile" || id === "events") {
      return [];
    }
    if (id === "bollinger") {
      return [
        line(COLORS.bollinger, undefined, 1),
        line(COLORS.bollinger, undefined, 1),
        line(COLORS.bollinger, undefined, 1),
      ];
    }
    if (id === "rsi") {
      const series = line(COLORS.rsi, "rsi");
      for (const level of [70, 30]) {
        series.createPriceLine({
          price: level,
          color: "#787b86",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: false,
          title: String(level),
        });
      }
      return [series];
    }
    if (id === "macd") {
      const histogram = chart.addHistogramSeries({
        priceScaleId: "macd",
        priceLineVisible: false,
        lastValueVisible: false,
      });
      return [
        histogram,
        line(COLORS.macd, "macd", 1),
        line(COLORS.signal, "macd", 1),
      ];
    }
    return [line(COLORS[id], undefined, id === "vwap" ? 2 : 1)];
  }

  /** Stacks the candles on top and one panel per lower indicator below. */
  function layout() {
    const panels = enabled.filter((id) => id === "rsi" || id === "macd");
    const lowerShare = panels.length * PANEL_HEIGHT;
    candleSeries
      .priceScale()
      .applyOptions({ scaleMargins: { top: 0.05, bottom: lowerShare + 0.05 } });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 1 - lowerShare - 0.15, bottom: lowerShare },
    });
    panels.forEach((id, index) => {
      const top = 1 - lowerShare + index * PANEL_HEIGHT;
      chart.priceScale(id).applyOptions({
        scaleMargins: {
          top: top + 0.02,
          bottom: 1 - top - PANEL_HEIGHT + 0.01,
        },
        borderColor: "#2a2e39",
      });
    });
  }

  const toLine = (values: Array<number | null>): LineData[] =>
    values.flatMap((value, index) =>
      value === null
        ? []
        : [{ time: candles[index].time as UTCTimestamp, value }],
    );

  /** True for minute and hour candles (VWAP only makes sense within a day). */
  const intraday = () =>
    candles.length > 1 &&
    candles[candles.length - 1].time - candles[candles.length - 2].time <
      20 * 3600;

  /** Pattern labels and event flags share the candles' markers, so they're drawn together. */
  function drawMarkers() {
    const found = enabled.includes("patterns") ? findPatterns(candles) : [];
    const markers: SeriesMarker<UTCTimestamp>[] = found.map(
      (pattern, position) => ({
        time: candles[pattern.index].time as UTCTimestamp,
        position: pattern.bias === "bearish" ? "aboveBar" : "belowBar",
        shape:
          pattern.bias === "bullish"
            ? "arrowUp"
            : pattern.bias === "bearish"
              ? "arrowDown"
              : "circle",
        color: PATTERN_COLORS[pattern.bias],
        // Only the newest few get a name, so a long chart doesn't drown in
        // labels; dojis are common, so they always get just a quiet dot.
        text:
          pattern.bias === "neutral" ||
          position < found.length - LABELED_PATTERNS
            ? ""
            : shortPatternName(pattern.name),
        size: pattern.bias === "neutral" ? 0.5 : 1,
      }),
    );
    const events = enabled.includes("events")
      ? eventMarkers(candles, earnings, ECONOMIC_EVENTS).markers
      : [];
    candleSeries.setMarkers(
      [...markers, ...events].sort((a, b) => a.time - b.time),
    );
  }

  function drawProfile() {
    const wanted = enabled.includes("volumeProfile");
    if (wanted !== profileShown) {
      if (wanted) candleSeries.attachPrimitive(profile);
      else candleSeries.detachPrimitive(profile);
      profileShown = wanted;
    }
    profile.refresh();
  }

  function draw() {
    const closes = candles.map((candle) => candle.close);
    drawMarkers();
    drawProfile();
    for (const id of enabled) {
      const series = drawn.get(id);
      if (!series) continue;
      if (id === "sma20" || id === "sma50" || id === "sma200") {
        series[0].setData(toLine(sma(closes, Number(id.slice(3)))));
      } else if (id === "ema9" || id === "ema21") {
        series[0].setData(toLine(ema(closes, Number(id.slice(3)))));
      } else if (id === "bollinger") {
        const bands = bollinger(closes);
        series[0].setData(toLine(bands.upper));
        series[1].setData(toLine(bands.middle));
        series[2].setData(toLine(bands.lower));
      } else if (id === "vwap") {
        series[0].setData(intraday() ? toLine(vwap(candles)) : []);
      } else if (id === "rsi") {
        series[0].setData(toLine(rsi(closes)));
      } else if (id === "macd") {
        const { macd: macdLine, signal } = macd(closes);
        const bars: HistogramData[] = macdLine.flatMap((value, index) => {
          const signalValue = signal[index];
          if (value === null || signalValue == null) return [];
          const gap = value - signalValue;
          return [
            {
              time: candles[index].time as UTCTimestamp,
              value: gap,
              color: gap >= 0 ? "rgba(38,166,154,0.6)" : "rgba(239,83,80,0.6)",
            },
          ];
        });
        series[0].setData(bars);
        series[1].setData(toLine(macdLine));
        series[2].setData(toLine(signal));
      }
    }
  }

  return {
    setEnabled(ids: IndicatorId[]) {
      for (const [id, series] of drawn) {
        if (!ids.includes(id)) {
          series.forEach((item) => chart.removeSeries(item));
          drawn.delete(id);
        }
      }
      for (const id of ids) {
        if (!drawn.has(id)) drawn.set(id, create(id));
      }
      enabled = INDICATORS.map((item) => item.id).filter((id) =>
        ids.includes(id),
      );
      layout();
      draw();
    },

    /** The shown stock's past earnings reactions (empty for funds or before they load). */
    setEarnings(next: EarningsMove[]) {
      earnings = next;
      drawMarkers();
    },

    setCandles(next: Candle[]) {
      candles = next;
      draw();
    },

    /** The latest value of each indicator shown, for the legend. */
    legend(): LegendEntry[] {
      const closes = candles.map((candle) => candle.close);
      const last = <T>(values: Array<T | null>) =>
        values[values.length - 1] ?? null;
      const price = (value: number | null) =>
        value === null ? "—" : value.toFixed(2);
      return enabled.map((id) => {
        const name = INDICATORS.find((item) => item.id === id)?.name ?? id;
        const color = COLORS[id];
        if (id.startsWith("sma"))
          return {
            name,
            color,
            value: price(last(sma(closes, Number(id.slice(3))))),
          };
        if (id.startsWith("ema"))
          return {
            name,
            color,
            value: price(last(ema(closes, Number(id.slice(3))))),
          };
        if (id === "bollinger") {
          const bands = bollinger(closes);
          return {
            name,
            color,
            value: `${price(last(bands.lower))} – ${price(last(bands.upper))}`,
          };
        }
        if (id === "vwap") {
          return {
            name,
            color,
            value: intraday()
              ? price(last(vwap(candles)))
              : "intraday candles only",
          };
        }
        if (id === "patterns") {
          const found = findPatterns(candles);
          const latest = found[found.length - 1];
          return {
            name,
            color,
            value: latest
              ? `last: ${latest.name} (${latest.bias})`
              : "none in view",
          };
        }
        if (id === "events") {
          const { flags } = eventMarkers(candles, earnings, ECONOMIC_EVENTS);
          const lastEarnings = [...flags]
            .reverse()
            .find((flag) => flag.label.startsWith("E "));
          return {
            name,
            color,
            value: flags.length
              ? `${flags.length} in view${lastEarnings ? ` · last earnings ${lastEarnings.label.slice(2)} on ${lastEarnings.date.slice(5)}` : ""}`
              : "none in view",
          };
        }
        if (id === "volumeProfile") {
          // Before the first redraw, measure all the candles.
          const shown = profile.profile ?? volumeProfile(candles);
          return {
            name,
            color,
            value: shown
              ? `most traded ≈ ${price(shown.peakPrice)}`
              : candles.length === 0
                ? "—"
                : "no volume data",
          };
        }
        if (id === "rsi") {
          const value = last(rsi(closes));
          return {
            name,
            color,
            value: value === null ? "—" : value.toFixed(1),
          };
        }
        const { macd: macdLine, signal } = macd(closes);
        const value = last(macdLine);
        const signalValue = last(signal);
        return {
          name,
          color,
          value:
            value === null || signalValue === null
              ? "—"
              : `${value.toFixed(2)} (${value > signalValue ? "above" : "below"} signal)`,
        };
      });
    },
  };
}
