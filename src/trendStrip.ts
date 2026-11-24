import { element } from "./dom";
import { fetchChart, type Timeframe } from "./marketApi";
import { readTrend, type TrendReading, trendVerdict } from "./trend";

const FRAMES: Timeframe[] = ["5m", "1h", "1D"];
const REFRESH_MS = 60_000;
const ARROWS = { up: "▲ Up", down: "▼ Down", sideways: "◆ Sideways" };

/**
 * The Trend strip under the Trade toolbar: the trend on 5-minute, hourly,
 * and daily candles, and whether they agree. Hover a candle size for why.
 */
export function createTrendStrip(symbol: () => string) {
  const cells = new Map(
    FRAMES.map((frame) => [
      frame,
      document.querySelector<HTMLElement>(`[data-trend-frame="${frame}"]`)!,
    ]),
  );
  const verdict = element("trend-verdict");
  let version = 0;
  let timer: ReturnType<typeof setInterval> | null = null;

  async function refresh() {
    const current = ++version;
    const stock = symbol();
    const readings = await Promise.all(
      FRAMES.map(async (frame): Promise<TrendReading | null> => {
        try {
          const data = await fetchChart(stock, frame);
          return readTrend(data.candles.map((candle) => candle.close));
        } catch {
          return null;
        }
      }),
    );
    if (current !== version) return;
    FRAMES.forEach((frame, index) => {
      const cell = cells.get(frame)!;
      const reading = readings[index];
      cell.textContent = `${frame} ${reading ? ARROWS[reading.direction] : "—"}`;
      cell.dataset.direction = reading?.direction ?? "";
      cell.title = reading
        ? `${frame} candles: ${reading.reason}`
        : `Not enough ${frame} candles to tell yet.`;
    });
    const all = trendVerdict(readings);
    verdict.textContent = all ?? "";
    verdict.dataset.direction = all?.startsWith("All ")
      ? all.slice(4)
      : "mixed";
  }

  return {
    /** Reads a new stock right away. */
    refresh: () => void refresh(),
    start() {
      void refresh();
      if (timer) clearInterval(timer);
      timer = setInterval(() => void refresh(), REFRESH_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
