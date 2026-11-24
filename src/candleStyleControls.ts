import type { CandleChart, CandleStyle } from "./chartView";
import { tierLocked, UNLOCKS_EVENT } from "./unlocks";

const STYLE_KEY = "paper-candle-style-v1";

function savedStyle(): CandleStyle {
  try {
    return localStorage.getItem(STYLE_KEY) === "heikinAshi"
      ? "heikinAshi"
      : "candles";
  } catch {
    return "candles";
  }
}

/**
 * The Candles / Heikin-Ashi switch on Trade. The choice is remembered;
 * Beginner shows plain candles until Chart tools (level 2) unlock.
 */
export function createCandleStyleControls(chart: CandleChart) {
  let chosen = savedStyle();
  const buttons = document.querySelectorAll<HTMLButtonElement>(
    "[data-candle-style]",
  );

  function apply() {
    chart.setCandleStyle(tierLocked(2) ? "candles" : chosen);
    buttons.forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.candleStyle === chosen),
      ),
    );
  }

  buttons.forEach((button) =>
    button.addEventListener("click", () => {
      chosen = button.dataset.candleStyle as CandleStyle;
      try {
        localStorage.setItem(STYLE_KEY, chosen);
      } catch {
        // The choice lasts until the page closes.
      }
      apply();
    }),
  );
  window.addEventListener(UNLOCKS_EVENT, apply);
  apply();
}
