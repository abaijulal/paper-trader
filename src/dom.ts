import { direction } from "./format";

export const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

export function cell(text: string, className = ""): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

/** Shows a profit/loss number, colored green, red, or gray. */
export function setSigned(id: string, amount: number, text: string): void {
  const target = element(id);
  target.textContent = text;
  target.className = direction(amount);
}

/** Briefly flashes a price green or red when it moves, like TradingView. */
export function flashPrice(
  target: HTMLElement,
  previous: number | undefined,
  next: number,
): void {
  if (previous === undefined || previous === next) return;
  target.classList.remove("tick-up", "tick-down");
  void target.offsetWidth; // Restarts the animation.
  target.classList.add(next > previous ? "tick-up" : "tick-down");
}

export const tradeTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

/** A page the router can show and hide; it only polls prices while shown. */
export interface Page {
  show(): void;
  hide(): void;
}

/** Runs `task` now and every `ms` until the returned function is called. */
export function repeat(task: () => void, ms: number): () => void {
  task();
  const timer = setInterval(task, ms);
  return () => clearInterval(timer);
}

/**
 * A short notice in the corner, like "Stop loss hit…", that fades after a few seconds.
 * "celebrate" is for something earned (a badge, a challenge, a level): it pops in and glows.
 */
export function showToast(
  message: string,
  tone: "up" | "down" | "neutral",
  effect?: "celebrate",
): void {
  const toast = document.createElement("p");
  toast.className = `toast ${tone} ${effect ?? ""}`.trim();
  toast.textContent = message;
  element("toasts").append(toast);
  setTimeout(() => toast.remove(), 8000);
}
