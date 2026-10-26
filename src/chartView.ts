import {
  type BarData,
  ColorType,
  CrosshairMode,
  createChart,
  type IPriceLine,
  type UTCTimestamp,
} from "lightweight-charts";
import type { FibLevel } from "./fibonacci";
import type { Candle } from "./marketApi";

const UP = "#26a69a";
const DOWN = "#ef5350";
const FIB_COLORS = [
  "#787b86",
  "#f23645",
  "#ff9800",
  "#4caf50",
  "#089981",
  "#00bcd4",
  "#787b86",
];
/** Each zoom click shows this share of the candles (or this many times more). */
const ZOOM_STEP = 0.6;

/** A TradingView-style candlestick chart with volume bars underneath. */
export function createCandleChart(container: HTMLElement) {
  const chart = createChart(container, {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: "#131722" },
      textColor: "#b2b5be",
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif",
    },
    grid: {
      vertLines: { color: "#1e222d" },
      horzLines: { color: "#1e222d" },
    },
    crosshair: { mode: CrosshairMode.Normal },
    rightPriceScale: { borderColor: "#2a2e39" },
    timeScale: {
      borderColor: "#2a2e39",
      timeVisible: true,
      secondsVisible: false,
    },
  });

  const candles = chart.addCandlestickSeries({
    upColor: UP,
    downColor: DOWN,
    borderVisible: false,
    wickUpColor: UP,
    wickDownColor: DOWN,
  });
  const volume = chart.addHistogramSeries({
    priceFormat: { type: "volume" },
    priceScaleId: "volume",
    lastValueVisible: false,
    priceLineVisible: false,
  });
  chart
    .priceScale("volume")
    .applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

  let costLine: IPriceLine | null = null;
  let costLinePrice: number | null = null;
  let fibLines: IPriceLine[] = [];
  let markerLine: IPriceLine | null = null;
  let lastTime = 0;
  let pendingPick: ((price: number | null) => void) | null = null;

  chart.subscribeClick((param) => {
    if (!pendingPick || !param.point) return;
    const clicked = candles.coordinateToPrice(param.point.y);
    if (clicked === null) return;
    // Like TradingView's magnet: snap to the clicked candle's high or low, whichever is closer.
    const bar = param.seriesData.get(candles) as BarData | undefined;
    const price = bar
      ? Math.abs(bar.high - clicked) < Math.abs(bar.low - clicked)
        ? bar.high
        : bar.low
      : clicked;
    finishPick(price);
  });

  function finishPick(price: number | null) {
    const resolve = pendingPick;
    pendingPick = null;
    container.classList.remove("picking");
    resolve?.(price);
  }

  const toBar = (candle: Candle) => ({
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
  });
  const toVolume = (candle: Candle) => ({
    time: candle.time as UTCTimestamp,
    value: candle.volume,
    color:
      candle.close >= candle.open
        ? "rgba(38,166,154,0.4)"
        : "rgba(239,83,80,0.4)",
  });

  return {
    /** Replaces everything, for a new symbol or timeframe. */
    show(data: Candle[]) {
      candles.setData(data.map(toBar));
      volume.setData(data.map(toVolume));
      lastTime = data[data.length - 1]?.time ?? 0;
      chart.timeScale().fitContent();
    },

    /** Applies a fresh poll: redraws the newest candle and adds any new ones, keeping the user's zoom. */
    update(data: Candle[]) {
      for (const candle of data) {
        if (candle.time >= lastTime) {
          candles.update(toBar(candle));
          volume.update(toVolume(candle));
          lastTime = candle.time;
        }
      }
    },

    /** Zooms in (factor below 1) or out (above 1), keeping the newest candle in view. */
    zoom(factor: number) {
      const timeScale = chart.timeScale();
      const range = timeScale.getVisibleLogicalRange();
      if (!range) return;
      const width = Math.max(10, (range.to - range.from) * factor);
      timeScale.setVisibleLogicalRange({
        from: range.to - width,
        to: range.to,
      });
    },

    zoomIn() {
      this.zoom(ZOOM_STEP);
    },

    zoomOut() {
      this.zoom(1 / ZOOM_STEP);
    },

    fit() {
      chart.timeScale().fitContent();
    },

    /** Waits for a click on the chart and returns its price, or null if cancelled. */
    pickPrice(): Promise<number | null> {
      finishPick(null);
      container.classList.add("picking");
      return new Promise((resolve) => (pendingPick = resolve));
    },

    cancelPick() {
      finishPick(null);
    },

    /** A temporary line showing the first point picked for a drawing. */
    markPrice(price: number | null) {
      if (markerLine) candles.removePriceLine(markerLine);
      markerLine =
        price === null
          ? null
          : candles.createPriceLine({
              price,
              color: "#b2b5be",
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: "Start",
            });
    },

    setFibLevels(levels: FibLevel[] | null) {
      fibLines.forEach((line) => candles.removePriceLine(line));
      fibLines = (levels ?? []).map((level, index) =>
        candles.createPriceLine({
          price: level.price,
          color: FIB_COLORS[index % FIB_COLORS.length],
          lineWidth: 1,
          lineStyle: 0,
          axisLabelVisible: true,
          title: `${(level.ratio * 100).toFixed(1)}%`,
        }),
      );
    },

    /** A dashed line at the average cost of the shares held, or none. */
    setCostLine(averageCost: number | null) {
      if (averageCost === costLinePrice) return;
      costLinePrice = averageCost;
      if (costLine) {
        candles.removePriceLine(costLine);
        costLine = null;
      }
      if (averageCost !== null) {
        costLine = candles.createPriceLine({
          price: averageCost,
          color: "#2962ff",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "Avg cost",
        });
      }
    },
  };
}

export type CandleChart = ReturnType<typeof createCandleChart>;
