import type { CandleChart } from "./chartView";
import { INDICATORS, type IndicatorId } from "./chartIndicators";
import { element } from "./dom";
import { INDICATOR_GUIDES } from "./guides";
import { infoButton } from "./infoButton";

const INDICATORS_KEY = "paper-indicators-v1";

function loadChoices(): IndicatorId[] {
  try {
    const saved = JSON.parse(localStorage.getItem(INDICATORS_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** The Indicators button, its checklist, and the legend of current values on the chart. */
export function createIndicatorControls(chart: CandleChart) {
  let chosen = loadChoices();
  const button = element("indicators-button");
  const panel = element("indicators-panel");

  function showPanel(open: boolean) {
    panel.hidden = !open;
    button.setAttribute("aria-pressed", String(open || chosen.length > 0));
  }

  function apply() {
    localStorage.setItem(INDICATORS_KEY, JSON.stringify(chosen));
    chart.setIndicators(chosen);
    button.textContent = chosen.length
      ? `Indicators (${chosen.length})`
      : "Indicators";
    showPanel(!panel.hidden);
    refreshLegend();
  }

  function refreshLegend() {
    element("indicator-legend").replaceChildren(
      ...chart.indicatorLegend().map((entry) => {
        const item = document.createElement("li");
        const swatch = document.createElement("span");
        swatch.className = "swatch";
        swatch.style.background = entry.color;
        const name = document.createElement("span");
        name.textContent = entry.name;
        const value = document.createElement("strong");
        value.textContent = entry.value;
        item.append(swatch, name, value);
        return item;
      }),
    );
  }

  element("indicator-list").replaceChildren(
    ...INDICATORS.map((indicator) => {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = chosen.includes(indicator.id);
      box.addEventListener("change", () => {
        chosen = box.checked
          ? [...chosen, indicator.id]
          : chosen.filter((id) => id !== indicator.id);
        apply();
      });
      const text = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = indicator.name;
      const about = document.createElement("small");
      about.textContent = indicator.about;
      text.append(name, about);
      label.append(
        box,
        text,
        infoButton(
          indicator.name,
          () => INDICATOR_GUIDES[indicator.id],
          () => label,
        ),
      );
      return label;
    }),
  );

  button.addEventListener("click", () => showPanel(panel.hidden));
  element("indicators-close").addEventListener("click", () => showPanel(false));
  apply();

  return { refreshLegend };
}
