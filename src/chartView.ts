import {
  ColorType,
  CrosshairMode,
  createChart,
  type IPriceLine,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle } from "./marketApi";

const UP = "#26a69a";
const DOWN = "#ef5350";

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
  let lastTime = 0;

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

    /** A dashed line at the average cost of the shares held, or none. */
    setCostLine(averageCost: number | null) {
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
