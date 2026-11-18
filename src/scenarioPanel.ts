import { heldVolatility } from "./optionMarks";
import { scenario, scenarioSymbols, signedDollars } from "./scenario";
import { store } from "./store";

const MAX_PERCENT = 20;

/**
 * The "What if…" sliders: one per stock held, from −20% to +20%, showing what
 * the account would make or lose if it closed there tomorrow, options
 * re-priced. Each panel keeps its own slider positions.
 */
export function createScenarioPanel(container: HTMLElement) {
  const percents = new Map<string, number>();
  let drawnFor = "";
  const rows = new Map<string, { label: HTMLElement; result: HTMLElement }>();
  const total = document.createElement("p");
  total.className = "scenario-total";

  function buildRows(symbols: string[]) {
    rows.clear();
    const heading = document.createElement("h3");
    heading.textContent = "What if…";
    const intro = document.createElement("p");
    intro.className = "muted scenario-intro";
    intro.textContent =
      "Drag to see what your account would make or lose if a stock closed that far away tomorrow. Options are re-priced, one day closer to expiring.";
    const list = document.createElement("div");
    list.className = "scenario-rows";
    for (const symbol of symbols) {
      const id = `${container.id}-${symbol}`;
      const row = document.createElement("div");
      row.className = "scenario-row";
      const name = document.createElement("label");
      name.htmlFor = id;
      name.textContent = symbol;
      const slider = document.createElement("input");
      slider.type = "range";
      slider.id = id;
      slider.min = String(-MAX_PERCENT);
      slider.max = String(MAX_PERCENT);
      slider.step = "1";
      slider.value = String(percents.get(symbol) ?? 0);
      const label = document.createElement("span");
      label.className = "scenario-percent";
      const result = document.createElement("span");
      result.className = "scenario-result";
      slider.addEventListener("input", () => {
        percents.set(symbol, Number(slider.value));
        update();
      });
      row.append(name, slider, label, result);
      list.append(row);
      rows.set(symbol, { label, result });
    }
    container.replaceChildren(heading, intro, list, total);
  }

  /** Recomputes every row from the latest prices without touching the sliders. */
  function update() {
    const now = Date.now() / 1000;
    let sum = 0;
    let moved = 0;
    for (const [symbol, { label, result }] of rows) {
      const percent = percents.get(symbol) ?? 0;
      const sign = percent > 0 ? "+" : percent < 0 ? "−" : "";
      label.textContent = `${sign}${Math.abs(percent)}%`;
      const price = store.prices[symbol];
      if (price === undefined) {
        result.textContent = "waiting for a price…";
        result.className = "scenario-result muted";
        continue;
      }
      const outcome = scenario(
        store.account,
        symbol,
        price,
        percent / 100,
        store.prices,
        heldVolatility,
        now,
      );
      const amount = outcome.shares + outcome.options;
      sum += amount;
      if (percent !== 0) moved++;
      const parts = [
        outcome.shares !== 0 ? `shares ${signedDollars(outcome.shares)}` : "",
        outcome.options !== 0
          ? `options ${signedDollars(outcome.options)}`
          : "",
        outcome.missing > 0
          ? `${outcome.missing} contract${outcome.missing === 1 ? "" : "s"} still loading`
          : "",
      ].filter(Boolean);
      const target = (price * (1 + percent / 100)).toFixed(2);
      result.textContent = `${signedDollars(amount)} at $${target}${parts.length > 1 ? ` (${parts.join(", ")})` : ""}`;
      result.className = `scenario-result ${amount > 0 ? "up" : amount < 0 ? "down" : "muted"}`;
    }
    total.hidden = rows.size < 2;
    total.textContent = `If all of these happen together: ${signedDollars(sum)}${moved === 0 ? " (just a day of time decay)" : ""}`;
    total.className = `scenario-total ${sum > 0 ? "up" : sum < 0 ? "down" : ""}`;
  }

  function render() {
    const symbols = scenarioSymbols(store.account);
    container.hidden = symbols.length === 0;
    const key = symbols.join();
    if (key !== drawnFor) {
      drawnFor = key;
      buildRows(symbols);
    }
    if (symbols.length > 0) update();
  }

  return { render };
}
