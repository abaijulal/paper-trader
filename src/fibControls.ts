import type { CandleChart } from "./chartView";
import { element } from "./dom";
import {
  type FibDrawing,
  FIB_RATIOS,
  newFibDrawing,
  reverseFib,
} from "./fibonacci";

const FIB_KEY = "paper-fib-v2";

function loadDrawings(): Record<string, FibDrawing> {
  try {
    return JSON.parse(localStorage.getItem(FIB_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

/** The Fib retracement buttons, settings panel, and saved drawings on the Trade page. */
export function createFibControls(chart: CandleChart) {
  const drawings = loadDrawings();
  let symbol = "";
  let picking = false;

  const button = element("fib-button");
  const toggle = element("fib-toggle");
  const settingsButton = element("fib-settings-button");
  const panel = element("fib-panel");
  const startInput = element<HTMLInputElement>("fib-start");
  const endInput = element<HTMLInputElement>("fib-end");
  const levelBoxes = element("fib-levels");

  const setHint = (text: string) => (element("tool-hint").textContent = text);

  function save(drawing: FibDrawing | null) {
    if (drawing) {
      drawings[symbol] = drawing;
    } else {
      delete drawings[symbol];
    }
    localStorage.setItem(FIB_KEY, JSON.stringify(drawings));
  }

  /** Saves, redraws, and refreshes the controls after any change. */
  function apply(drawing: FibDrawing | null) {
    save(drawing);
    chart.setFib(drawing);
    render();
  }

  function render() {
    const drawing = drawings[symbol];
    toggle.hidden = !drawing;
    settingsButton.hidden = !drawing;
    if (!drawing) {
      showPanel(false);
      return;
    }
    toggle.textContent = drawing.visible ? "Hide Fib" : "Show Fib";
    toggle.setAttribute("aria-pressed", String(drawing.visible));
    // Don't overwrite a box the user is typing in.
    if (document.activeElement !== startInput) {
      startInput.value = drawing.start.toFixed(2);
    }
    if (document.activeElement !== endInput) {
      endInput.value = drawing.end.toFixed(2);
    }
    levelBoxes.querySelectorAll<HTMLInputElement>("input").forEach((box) => {
      box.checked = drawing.ratios.includes(Number(box.value));
    });
  }

  function showPanel(open: boolean) {
    panel.hidden = !open;
    settingsButton.setAttribute("aria-pressed", String(open));
  }

  function cancel() {
    if (!picking) return;
    picking = false;
    chart.cancelPick();
    chart.markPrice(null);
    button.setAttribute("aria-pressed", "false");
    setHint("");
  }

  async function draw() {
    if (picking) {
      cancel();
      return;
    }
    picking = true;
    button.setAttribute("aria-pressed", "true");
    setHint(
      "Click where the move started (the swing low for an uptrend). Esc cancels.",
    );
    const start = await chart.pickPrice();
    if (start === null) return;
    chart.markPrice(start);
    setHint("Now click where the move ended (the swing high for an uptrend).");
    const end = await chart.pickPrice();
    if (end === null) return;
    picking = false;
    chart.markPrice(null);
    button.setAttribute("aria-pressed", "false");
    const previous = drawings[symbol];
    apply({
      ...newFibDrawing(start, end),
      // A redraw keeps the levels the user picked.
      ratios: previous?.ratios ?? newFibDrawing(start, end).ratios,
    });
    setHint(
      `Fib drawn from ${start.toFixed(2)} to ${end.toFixed(2)}. Drag its thick lines to adjust.`,
    );
  }

  /** Applies a typed start or end price, ignoring anything that isn't a positive number. */
  function readPrice(input: HTMLInputElement, key: "start" | "end") {
    const drawing = drawings[symbol];
    const price = Number(input.value);
    if (!drawing || !(price > 0)) return;
    apply({ ...drawing, [key]: price });
  }

  // One checkbox per level, built once.
  levelBoxes.replaceChildren(
    ...FIB_RATIOS.map((ratio) => {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = String(ratio);
      box.addEventListener("change", () => {
        const drawing = drawings[symbol];
        if (!drawing) return;
        const ratios = box.checked
          ? [...drawing.ratios, ratio]
          : drawing.ratios.filter((existing) => existing !== ratio);
        apply({ ...drawing, ratios });
      });
      label.append(box, `${(ratio * 100).toFixed(1)}%`);
      return label;
    }),
  );

  button.addEventListener("click", () => void draw());
  toggle.addEventListener("click", () => {
    const drawing = drawings[symbol];
    if (drawing) apply({ ...drawing, visible: !drawing.visible });
  });
  settingsButton.addEventListener("click", () => showPanel(panel.hidden));
  element("fib-panel-close").addEventListener("click", () => showPanel(false));
  startInput.addEventListener("change", () => readPrice(startInput, "start"));
  endInput.addEventListener("change", () => readPrice(endInput, "end"));
  element("fib-reverse").addEventListener("click", () => {
    const drawing = drawings[symbol];
    if (drawing) apply(reverseFib(drawing));
  });
  element("fib-delete").addEventListener("click", () => {
    apply(null);
    setHint("Fib deleted.");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cancel();
  });
  chart.onFibDragged((drawing, finished) => {
    drawings[symbol] = drawing;
    if (finished) save(drawing);
    render();
  });

  return {
    /** Shows the saved Fib (if any) for the symbol now on the chart. */
    loadSymbol(next: string) {
      cancel();
      symbol = next;
      chart.setFib(drawings[symbol] ?? null);
      render();
    },
    cancel,
  };
}
