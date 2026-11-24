import {
  type BarData,
  ColorType,
  CrosshairMode,
  createChart,
  type IPriceLine,
  type ISeriesApi,
  PriceScaleMode,
  type SeriesMarker,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  createIndicatorLayer,
  type IndicatorId,
  type LegendEntry,
} from "./chartIndicators";
import { type FibDrawing, fibonacciLevels } from "./fibonacci";
import { fitWhenSized } from "./fitWhenSized";
import { mergeCandles } from "./mergeCandles";
import { anchoredVwap } from "./indicators";
import type { Candle, EarningsMove } from "./marketApi";
import {
  heikinAshi,
  nextHeikinAshi,
  type SmoothedCandle,
} from "./volumeProfile";

/** Plain candles, or Heikin-Ashi's smoothed ones. */
export type CandleStyle = "candles" | "heikinAshi";

const UP = "#26a69a";
/** One color per anchored VWAP (up to 3). */
const ANCHOR_COLORS = ["#e040fb", "#ab47bc", "#7e57c2"];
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

/** A draggable horizontal line for a stop, target, or limit order. */
/** A point the trader clicked: its price and the time of the candle under it. */
export interface PickedPoint {
  price: number;
  time: number | null;
}

/** A trend line between two candles, or a flat support/resistance line. */
export type ChartDrawing =
  | {
      kind: "trend";
      from: { time: number; price: number };
      to: { time: number; price: number };
    }
  | { kind: "level"; price: number };

const DRAWING_COLOR = "#e0e3eb";

/** Another stock drawn over the chart as a line, for comparing moves. */
export interface Comparison {
  symbol: string;
  color: string;
  candles: Candle[];
}

export interface OrderLine {
  id: string;
  price: number;
  color: string;
  title: string;
  /** A preview that can't be dragged, drawn thinner and dotted (a bracket's exits before it fills). */
  fixed?: boolean;
}

/** A TradingView-style candlestick chart with volume bars underneath. */
export function createCandleChart(
  container: HTMLElement,
  options: { hideTimes?: boolean } = {},
) {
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
      // The guessing game hides dates so the answer can't be looked up.
      visible: !options.hideTimes,
    },
    ...(options.hideTimes ? { localization: { timeFormatter: () => "" } } : {}),
  });

  const fitAll = fitWhenSized(chart.timeScale());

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
  let alertLines: IPriceLine[] = [];
  let alertPrices: number[] = [];
  let fibLines: IPriceLine[] = [];
  let markerLine: IPriceLine | null = null;
  /** Every candle shown, oldest first, so indicators can be recalculated. */
  let history: Candle[] = [];
  let candleStyle: CandleStyle = "candles";
  /** Heikin-Ashi candles matching `history`, while that style is on. */
  let smoothed: SmoothedCandle[] = [];
  /** Heikin-Ashi prices aren't real, so this line marks the real last price. */
  let realPriceLine: IPriceLine | null = null;
  const indicators = createIndicatorLayer(chart, candles, volume);
  let pendingPick: ((point: PickedPoint | null) => void) | null = null;
  /** Trend lines and flat lines the trader drew. */
  let drawingSeries: ISeriesApi<"Line">[] = [];
  /** Anchored VWAP start times and their lines, one per anchor. */
  let anchors: number[] = [];
  let anchorSeries: ISeriesApi<"Line">[] = [];
  let levelLines: IPriceLine[] = [];
  /** One line per compared stock, by symbol. */
  const compareSeries = new Map<string, ISeriesApi<"Line">>();
  let fib: FibDrawing | null = null;
  let onFibDragged: (drawing: FibDrawing, finished: boolean) => void = () => {};
  /** Stop, target, and limit-order lines, which can be dragged to new prices. */
  let orderLines: Array<OrderLine & { line: IPriceLine }> = [];
  let onOrderLineDragged: (
    id: string,
    price: number,
    finished: boolean,
  ) => void = () => {};
  type Handle =
    { kind: "fib"; end: "start" | "end" } | { kind: "order"; id: string };
  let dragging: Handle | null = null;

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

  const near = (price: number, y: number) => {
    const lineY = candles.priceToCoordinate(price);
    return lineY !== null && Math.abs(lineY - y) <= GRAB_DISTANCE_PX;
  };

  /** The draggable line (if any) under the pointer: order lines first, then the Fib's ends. */
  function handleAt(y: number): Handle | null {
    const order = orderLines.find((line) => !line.fixed && near(line.price, y));
    if (order) return { kind: "order", id: order.id };
    if (fib && fib.visible) {
      for (const end of ["end", "start"] as const) {
        if (near(fib[end], y)) return { kind: "fib", end };
      }
    }
    return null;
  }

  const pointerY = (event: PointerEvent) =>
    event.clientY - container.getBoundingClientRect().top;

  // Pointer events fire before the chart's own mouse handlers, so turning off
  // panning here lets a drag move a line instead of the chart.
  container.addEventListener(
    "pointerdown",
    (event) => {
      if (pendingPick) return;
      const handle = handleAt(pointerY(event));
      if (!handle) return;
      dragging = handle;
      chart.applyOptions({ handleScroll: false, handleScale: false });
      container.setPointerCapture(event.pointerId);
    },
    true,
  );
  container.addEventListener("pointermove", (event) => {
    const y = pointerY(event);
    if (!dragging) {
      container.classList.toggle("over-fib-handle", handleAt(y) !== null);
      return;
    }
    const raw = candles.coordinateToPrice(y);
    if (raw === null) return;
    const price = Math.round(raw * 100) / 100;
    if (dragging.kind === "fib" && fib) {
      fib = { ...fib, [dragging.end]: price };
      drawFib();
      onFibDragged(fib, false);
    } else if (dragging.kind === "order") {
      const id = dragging.id;
      const line = orderLines.find((candidate) => candidate.id === id);
      if (!line) return;
      line.price = price;
      line.line.applyOptions({ price });
      onOrderLineDragged(id, price, false);
    }
  });
  const endDrag = () => {
    if (!dragging) return;
    const finished = dragging;
    dragging = null;
    chart.applyOptions({ handleScroll: true, handleScale: true });
    if (finished.kind === "fib" && fib) {
      onFibDragged(fib, true);
    } else if (finished.kind === "order") {
      const line = orderLines.find((candidate) => candidate.id === finished.id);
      if (line) onOrderLineDragged(line.id, line.price, true);
    }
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
    const time = typeof param.time === "number" ? param.time : null;
    finishPick({ price, time });
  });

  function finishPick(point: PickedPoint | null) {
    const resolve = pendingPick;
    pendingPick = null;
    container.classList.remove("picking");
    resolve?.(point);
  }

  const toBar = (candle: SmoothedCandle) => ({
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

  /** Redraws each anchored VWAP from the candles shown. */
  function drawAnchors() {
    anchorSeries.forEach((series, index) => {
      const values = anchoredVwap(history, anchors[index]);
      series.setData(
        values.flatMap((value, at) =>
          value === null
            ? []
            : [{ time: history[at].time as UTCTimestamp, value }],
        ),
      );
    });
  }

  /** In Heikin-Ashi, hides the smoothed last price and shows the real one instead. */
  function syncRealPrice() {
    const last = history[history.length - 1];
    const smoothing = candleStyle === "heikinAshi" && last !== undefined;
    candles.applyOptions({
      lastValueVisible: !smoothing,
      priceLineVisible: !smoothing,
    });
    if (!smoothing) {
      if (realPriceLine) candles.removePriceLine(realPriceLine);
      realPriceLine = null;
      return;
    }
    const options = {
      price: last.close,
      color: last.close >= last.open ? UP : DOWN,
    };
    if (realPriceLine) realPriceLine.applyOptions(options);
    else {
      realPriceLine = candles.createPriceLine({
        ...options,
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "",
      });
    }
  }

  /** Draws every candle in the current style. */
  function drawCandles() {
    if (candleStyle === "heikinAshi") {
      smoothed = heikinAshi(history);
      candles.setData(smoothed.map(toBar));
    } else {
      smoothed = [];
      candles.setData(history.map(toBar));
    }
    syncRealPrice();
  }

  return {
    /** Replaces everything, for a new symbol or timeframe. */
    show(data: Candle[]) {
      history = [...data];
      drawCandles();
      volume.setData(data.map(toVolume));
      indicators.setCandles(history);
      drawAnchors();
      fitAll();
    },

    /**
     * Applies a fresh poll, keeping the user's zoom: grows the live candle,
     * adds new ones, and fixes earlier candles whose real values arrived
     * late (see mergeCandles).
     */
    update(data: Candle[]) {
      const shownBefore = history.length;
      const { candles: merged, firstChanged } = mergeCandles(history, data);
      if (firstChanged === null) return;
      history = merged;
      if (firstChanged < shownBefore - 1) {
        // An older candle changed: series can only update their newest bar, so redraw.
        drawCandles();
        volume.setData(history.map(toVolume));
      } else {
        for (let index = firstChanged; index < history.length; index++) {
          const candle = history[index];
          volume.update(toVolume(candle));
          if (candleStyle === "heikinAshi") {
            smoothed[index] = nextHeikinAshi(smoothed[index - 1], candle);
            smoothed.length = index + 1;
            candles.update(toBar(smoothed[index]));
          } else {
            candles.update(toBar(candle));
          }
        }
        syncRealPrice();
      }
      indicators.setCandles(history);
      drawAnchors();
    },

    /** Switches between plain and Heikin-Ashi candles, keeping the zoom. */
    setCandleStyle(style: CandleStyle) {
      if (style === candleStyle) return;
      candleStyle = style;
      if (history.length > 0) drawCandles();
    },

    /** The stock's past earnings reactions, for the Earnings & events flags. */
    setEarningsMoves(moves: EarningsMove[]) {
      indicators.setEarnings(moves);
    },

    /** Shows the chosen indicators (moving averages, bands, RSI, MACD…). */
    setIndicators(ids: IndicatorId[]) {
      indicators.setEnabled(ids);
    },

    /** Each shown indicator's latest value, for a legend. */
    indicatorLegend(): LegendEntry[] {
      const dateOf = (time: number) =>
        new Date(time * 1000).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });
      return [
        ...indicators.legend(),
        ...anchors.map((time, index) => {
          const value = anchoredVwap(history, time).at(-1) ?? null;
          return {
            name: `AVWAP from ${dateOf(time)}`,
            color: ANCHOR_COLORS[index],
            value:
              value === null ? "starts before these candles" : value.toFixed(2),
          };
        }),
      ];
    },

    /** Draws a VWAP line from each anchor time (candle seconds) on. */
    setAnchoredVwaps(times: number[]) {
      anchorSeries.forEach((series) => chart.removeSeries(series));
      anchors = [...times];
      anchorSeries = anchors.map((_, index) =>
        chart.addLineSeries({
          color: ANCHOR_COLORS[index],
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          crosshairMarkerVisible: false,
        }),
      );
      drawAnchors();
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
    async pickPrice(): Promise<number | null> {
      return (await this.pickPoint())?.price ?? null;
    },

    /** Waits for a click on the chart and returns its price and candle time, or null if cancelled. */
    pickPoint(): Promise<PickedPoint | null> {
      finishPick(null);
      container.classList.add("picking");
      return new Promise((resolve) => (pendingPick = resolve));
    },

    /**
     * Draws other stocks as lines over the chart. With any shown, the price
     * axis switches to % change from the left edge so they can be compared.
     */
    setComparisons(list: Comparison[]) {
      for (const [symbol, series] of compareSeries) {
        if (!list.some((item) => item.symbol === symbol)) {
          chart.removeSeries(series);
          compareSeries.delete(symbol);
        }
      }
      for (const item of list) {
        let series = compareSeries.get(item.symbol);
        if (!series) {
          series = chart.addLineSeries({
            color: item.color,
            lineWidth: 2,
            priceLineVisible: false,
            lastValueVisible: true,
            crosshairMarkerVisible: false,
            title: item.symbol,
          });
          compareSeries.set(item.symbol, series);
        }
        series.setData(
          item.candles.map((candle) => ({
            time: candle.time as UTCTimestamp,
            value: candle.close,
          })),
        );
      }
      candles.priceScale().applyOptions({
        mode: list.length ? PriceScaleMode.Percentage : PriceScaleMode.Normal,
      });
    },

    /** Draws the trader's trend lines (between two candles) and flat lines (one price). */
    setDrawings(drawings: ChartDrawing[]) {
      drawingSeries.forEach((series) => chart.removeSeries(series));
      levelLines.forEach((line) => candles.removePriceLine(line));
      drawingSeries = [];
      levelLines = [];
      for (const drawing of drawings) {
        if (drawing.kind === "level") {
          levelLines.push(
            candles.createPriceLine({
              price: drawing.price,
              color: DRAWING_COLOR,
              lineWidth: 1,
              lineStyle: 0,
              axisLabelVisible: true,
              title: "",
            }),
          );
          continue;
        }
        const series = chart.addLineSeries({
          color: DRAWING_COLOR,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
          // A drawing shouldn't stretch the price axis.
          autoscaleInfoProvider: () => null,
        });
        const points = [drawing.from, drawing.to].sort(
          (a, b) => a.time - b.time,
        );
        series.setData(
          points.map((point) => ({
            time: point.time as UTCTimestamp,
            value: point.price,
          })),
        );
        drawingSeries.push(series);
      }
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

    /** Draws the stop, target, and limit-order lines (skipped while one is being dragged). */
    setOrderLines(lines: OrderLine[]) {
      if (dragging?.kind === "order") return;
      const unchanged =
        lines.length === orderLines.length &&
        lines.every(
          (line, index) =>
            line.id === orderLines[index].id &&
            line.price === orderLines[index].price &&
            line.title === orderLines[index].title,
        );
      if (unchanged) return;
      orderLines.forEach((line) => candles.removePriceLine(line.line));
      orderLines = lines.map((line) => ({
        ...line,
        line: candles.createPriceLine({
          price: line.price,
          color: line.color,
          lineWidth: line.fixed ? 1 : 2,
          lineStyle: line.fixed ? 1 : 2,
          axisLabelVisible: true,
          title: line.title,
        }),
      }));
    },

    /** Called while the user drags an order line, and once more (finished) when they let go. */
    onOrderLineDragged(
      listener: (id: string, price: number, finished: boolean) => void,
    ) {
      onOrderLineDragged = listener;
    },

    /** Called while the user drags a Fib line, and once more (finished) when they let go. */
    onFibDragged(listener: (drawing: FibDrawing, finished: boolean) => void) {
      onFibDragged = listener;
    },

    /** Dotted yellow lines at the prices of waiting alerts. */
    setAlertLines(prices: number[]) {
      if (
        prices.length === alertPrices.length &&
        prices.every((price, index) => price === alertPrices[index])
      ) {
        return;
      }
      alertPrices = prices;
      alertLines.forEach((line) => candles.removePriceLine(line));
      alertLines = prices.map((price) =>
        candles.createPriceLine({
          price,
          color: "#f0b90b",
          lineWidth: 1,
          lineStyle: 1,
          axisLabelVisible: true,
          title: "Alert",
        }),
      );
    },

    /** Arrows on candles, such as where a reviewed trade was bought and sold. */
    setMarkers(markers: SeriesMarker<UTCTimestamp>[]) {
      candles.setMarkers(markers);
    },

    /** Every candle on the chart now, oldest first. */
    candles(): Candle[] {
      return history;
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
