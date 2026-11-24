import type { IndicatorId } from "./chartIndicators";
import type { CandleChart, ChartDrawing, Comparison } from "./chartView";
import type { FibDrawing } from "./fibonacci";
import { tierLocked, UNLOCKS_EVENT } from "./unlocks";

/**
 * The main Trade chart with Beginner's locked tools left off: indicators
 * (level 2), drawn lines, anchored VWAPs, and the Fib (level 3), and compared
 * stocks (level 4).
 * What each tool asked for is kept, so it reappears once unlocked or in
 * Advanced, and saved choices are never lost.
 */
export function gateChartTools(chart: CandleChart): CandleChart {
  let indicators: IndicatorId[] = [];
  let drawings: ChartDrawing[] = [];
  let fib: FibDrawing | null = null;
  let comparisons: Comparison[] = [];
  let anchors: number[] = [];

  const drawIndicators = () =>
    chart.setIndicators(tierLocked(2) ? [] : indicators);
  const drawLines = () => chart.setDrawings(tierLocked(3) ? [] : drawings);
  const drawFib = () => chart.setFib(tierLocked(3) ? null : fib);
  const drawAnchors = () =>
    chart.setAnchoredVwaps(tierLocked(3) ? [] : anchors);
  const drawComparisons = () =>
    chart.setComparisons(tierLocked(4) ? [] : comparisons);

  window.addEventListener(UNLOCKS_EVENT, () => {
    drawIndicators();
    drawLines();
    drawFib();
    drawAnchors();
    drawComparisons();
  });

  return {
    ...chart,
    setIndicators(ids) {
      indicators = ids;
      drawIndicators();
    },
    setDrawings(next) {
      drawings = next;
      drawLines();
    },
    setFib(next) {
      fib = next;
      drawFib();
    },
    setAnchoredVwaps(next) {
      anchors = next;
      drawAnchors();
    },
    setComparisons(list) {
      comparisons = list;
      drawComparisons();
    },
  };
}
