import type {
  IChartApi,
  ISeriesApi,
  ISeriesPrimitive,
  ISeriesPrimitivePaneRenderer,
  ISeriesPrimitivePaneView,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from "lightweight-charts";
import type { Candle } from "./marketApi";
import { type VolumeProfile, volumeProfile } from "./volumeProfile";

type DrawTarget = Parameters<ISeriesPrimitivePaneRenderer["draw"]>[0];

/** The longest bar takes this share of the chart's width. */
const MAX_WIDTH_SHARE = 0.25;
const ROW_COLOR = "rgba(41, 98, 255, 0.28)";
const PEAK_COLOR = "rgba(240, 185, 11, 0.75)";
const PEAK_LINE = "rgba(240, 185, 11, 0.55)";

/**
 * Volume profile bars on the right edge of the main chart: shares traded at
 * each price over the candles in view, with the busiest price in yellow and
 * a dashed line across. Drawn behind the candles and recomputed on every
 * redraw, so it follows zooming and scrolling.
 */
export class VolumeProfileOverlay implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<SeriesType> | null = null;
  private requestUpdate: (() => void) | null = null;
  /** The profile last drawn, for the legend. */
  profile: VolumeProfile | null = null;
  private readonly view: ISeriesPrimitivePaneView = {
    zOrder: () => "bottom",
    renderer: () => ({ draw: (target) => this.draw(target) }),
  };

  constructor(private readonly candles: () => Candle[]) {}

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart as IChartApi;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
    this.profile = null;
  }

  /** Redraw after the candles change. */
  refresh(): void {
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    const all = this.candles();
    const range = this.chart?.timeScale().getVisibleRange();
    const inView = range
      ? all.filter(
          (candle) =>
            candle.time >= (range.from as number) &&
            candle.time <= (range.to as number),
        )
      : all;
    this.profile = volumeProfile(inView.length > 1 ? inView : all);
  }

  paneViews(): readonly ISeriesPrimitivePaneView[] {
    return [this.view];
  }

  private draw(target: DrawTarget): void {
    const profile = this.profile;
    const series = this.series;
    if (!profile || !series) return;
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const most = Math.max(...profile.volumes);
      const maxWidth = mediaSize.width * MAX_WIDTH_SHARE;
      profile.volumes.forEach((volume, row) => {
        const top = series.priceToCoordinate(
          profile.low + (row + 1) * profile.rowSize,
        );
        const bottom = series.priceToCoordinate(
          profile.low + row * profile.rowSize,
        );
        if (top === null || bottom === null || volume <= 0) return;
        const width = (volume / most) * maxWidth;
        context.fillStyle = row === profile.peakRow ? PEAK_COLOR : ROW_COLOR;
        // A 1px gap between rows keeps them readable.
        context.fillRect(
          mediaSize.width - width,
          top,
          width,
          Math.max(1, bottom - top - 1),
        );
      });
      const peakY = series.priceToCoordinate(profile.peakPrice);
      if (peakY === null) return;
      context.strokeStyle = PEAK_LINE;
      context.lineWidth = 1;
      context.setLineDash([4, 4]);
      context.beginPath();
      context.moveTo(0, Math.round(peakY) + 0.5);
      context.lineTo(mediaSize.width, Math.round(peakY) + 0.5);
      context.stroke();
      context.setLineDash([]);
    });
  }
}
