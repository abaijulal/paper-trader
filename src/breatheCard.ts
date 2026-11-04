import { element } from "./dom";

const COOL_DOWN_SECONDS = 60;

/**
 * The "Take a breath" card shown before a risky trade. Resolves true if the
 * trader chooses to place it anyway, false if they cancel.
 */
export function confirmAfterBreath(reasons: string[]): Promise<boolean> {
  const layer = element("breathe-layer");
  const list = element("breathe-reasons");
  const timer = element("breathe-timer");
  const cancel = element<HTMLButtonElement>("breathe-cancel");
  const proceed = element<HTMLButtonElement>("breathe-proceed");

  list.replaceChildren(
    ...reasons.map((reason) => {
      const item = document.createElement("li");
      item.textContent = reason;
      return item;
    }),
  );
  layer.hidden = false;
  cancel.focus();

  let left = COOL_DOWN_SECONDS;
  const tick = () => {
    timer.textContent =
      left > 0
        ? `Many traders step away for a minute first: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
        : "A minute has passed. If the setup still looks good, go ahead.";
    left--;
  };
  tick();
  const interval = setInterval(tick, 1000);

  return new Promise((resolve) => {
    function finish(placed: boolean) {
      clearInterval(interval);
      layer.hidden = true;
      cancel.removeEventListener("click", onCancel);
      proceed.removeEventListener("click", onProceed);
      document.removeEventListener("keydown", onKey);
      resolve(placed);
    }
    const onCancel = () => finish(false);
    const onProceed = () => finish(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish(false);
    };
    cancel.addEventListener("click", onCancel);
    proceed.addEventListener("click", onProceed);
    document.addEventListener("keydown", onKey);
  });
}
