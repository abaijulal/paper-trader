/** The parts of a chart's time scale that fitting needs. */
export interface FittableTimeScale {
  width(): number;
  fitContent(): void;
  subscribeSizeChange(handler: (width: number, height: number) => void): void;
}

/**
 * Fits every candle into view, now or, if the chart hasn't been given a
 * width yet, as soon as it has one. A chart made while its page is hidden
 * starts 0 pixels wide; fitting then squeezes the candles into the right
 * edge once the chart grows. Returns the function to call for each fit.
 */
export function fitWhenSized(timeScale: FittableTimeScale): () => void {
  let waiting = false;
  timeScale.subscribeSizeChange((width) => {
    if (waiting && width > 0) {
      waiting = false;
      timeScale.fitContent();
    }
  });
  return () => {
    if (timeScale.width() > 0) {
      waiting = false;
      timeScale.fitContent();
    } else {
      waiting = true;
    }
  };
}
