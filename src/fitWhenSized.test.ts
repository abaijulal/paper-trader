import { describe, expect, it } from "vitest";
import { type FittableTimeScale, fitWhenSized } from "./fitWhenSized";

/** A time scale whose width the test controls. */
function fakeTimeScale(startWidth: number) {
  let width = startWidth;
  const handlers: Array<(width: number, height: number) => void> = [];
  const fits: number[] = [];
  const timeScale: FittableTimeScale = {
    width: () => width,
    fitContent: () => void fits.push(width),
    subscribeSizeChange: (handler) => void handlers.push(handler),
  };
  return {
    timeScale,
    fits,
    resize(next: number) {
      width = next;
      handlers.forEach((handler) => handler(next, 400));
    },
  };
}

describe("fitWhenSized", () => {
  it("fits right away when the chart already has a width", () => {
    const chart = fakeTimeScale(600);
    fitWhenSized(chart.timeScale)();
    expect(chart.fits).toEqual([600]);
  });

  it("waits for a chart that is still 0 pixels wide (the squeezed 1m chart)", () => {
    const chart = fakeTimeScale(0);
    const fit = fitWhenSized(chart.timeScale);
    fit();
    expect(chart.fits).toEqual([]);
    chart.resize(631);
    expect(chart.fits).toEqual([631]);
  });

  it("fits only once, not on every later resize", () => {
    const chart = fakeTimeScale(0);
    fitWhenSized(chart.timeScale)();
    chart.resize(631);
    chart.resize(800);
    expect(chart.fits).toEqual([631]);
  });

  it("ignores a resize that still has no width", () => {
    const chart = fakeTimeScale(0);
    fitWhenSized(chart.timeScale)();
    chart.resize(0);
    expect(chart.fits).toEqual([]);
    chart.resize(500);
    expect(chart.fits).toEqual([500]);
  });

  it("doesn't refit on resize when nothing was waiting", () => {
    const chart = fakeTimeScale(600);
    fitWhenSized(chart.timeScale)();
    chart.resize(700);
    expect(chart.fits).toEqual([600]);
  });
});
