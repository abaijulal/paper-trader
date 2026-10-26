import {
  type BarData,
  ColorType,
  CrosshairMode,
  createChart,
  type IPriceLine,
  type UTCTimestamp,
} from "lightweight-charts";
import { type FibDrawing, fibonacciLevels } from "./fibonacci";
import type { Candle } from "./marketApi";

const UP = "#26a69a";
const DOWN = "#ef5350";
const FIB_COLORS: Record<number, string> = {
  0: "#787b86",
  0.236: "#f23645",
  0.382: "#ff9800",
  0.5: "#4caf50",
  0.618: "#089981",
  0.786: "#00bcd4",
  1: "#787b86",
  1.272: "#9c27b0",
  1.618: "#e91e63",
};
/** How close (in pixels) the pointer must be to grab a Fib line. */
const GRAB_DISTANCE_PX = 6;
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
  let fib: FibDrawing | null = null;
  let draggingFib: "start" | "end" | null = null;
  let onFibDragged: (drawing: FibDrawing, finished: boolean) => void = () => {};

  function drawFib() {
    fibLines.forEach((line) => candles.removePriceLine(line));
    fibLines = [];
    if (!fib || !fib.visible) return;
    const drawing = fib;
    fibLines = fibonacciLevels(drawing.start, drawing.end, drawing.ratios).map(
      (level) => {
        const isHandle = level.ratio === 0 || level.ratio === 1;
        return candles.createPriceLine({
          price: level.price,
          color: FIB_COLORS[level.ratio] ?? "#787b86",
          lineWidth: isHandle ? 2 : 1,
          lineStyle: 0,
          axisLabelVisible: true,
          title: `${(level.ratio * 100).toFixed(1)}%`,
        });
      },
    );
  }

  /** Which end of the Fib (if any) is under the pointer, for dragging. */
  function fibHandleAt(y: number): "start" | "end" | null {
    if (!fib || !fib.visible) return null;
    for (const handle of ["end", "start"] as const) {
      const lineY = candles.priceToCoordinate(fib[handle]);
      if (lineY !== null && Math.abs(lineY - y) <= GRAB_DISTANCE_PX) {
        return handle;
      }
    }
    return null;
  }

  const pointerY = (event: PointerEvent) =>
    event.clientY - container.getBoundingClientRect().top;

  // Pointer events fire before the chart's own mouse handlers, so turning off
  // panning here lets a drag move the Fib line instead of the chart.
  container.addEventListener(
    "pointerdown",
    (event) => {
      if (pendingPick) return;
      const handle = fibHandleAt(pointerY(event));
      if (!handle) return;
      draggingFib = handle;
      chart.applyOptions({ handleScroll: false, handleScale: false });
      container.setPointerCapture(event.pointerId);
    },
    true,
  );
  container.addEventListener("pointermove", (event) => {
    const y = pointerY(event);
    if (!draggingFib || !fib) {
      container.classList.toggle("over-fib-handle", fibHandleAt(y) !== null);
      return;
    }
    const price = candles.coordinateToPrice(y);
    if (price === null) return;
    fib = { ...fib, [draggingFib]: Math.round(price * 100) / 100 };
    drawFib();
    onFibDragged(fib, false);
  });
  const endDrag = () => {
    if (!draggingFib || !fib) return;
    draggingFib = null;
    chart.applyOptions({ handleScroll: true, handleScale: true });
    onFibDragged(fib, true);
  };
  container.addEventListener("pointerup", endDrag);
  container.addEventListener("pointercancel", endDrag);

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

    /** Draws (or removes) the user's Fib retracement. */
    setFib(drawing: FibDrawing | null) {
      fib = drawing;
      drawFib();
    },

    /** Called while the user drags a Fib line, and once more (finished) when they let go. */
    onFibDragged(listener: (drawing: FibDrawing, finished: boolean) => void) {
      onFibDragged = listener;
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
