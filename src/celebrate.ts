import { create, prefersReducedMotion } from "./ui";

const CONFETTI_COUNT = 40;
const CONFETTI_COLORS = ["#8b9cff", "#6ee7a8", "#ffd27a", "#ff8a8a", "#ffc27a"];
const CELEBRATION_MS = 3200;

export const MILESTONE_MESSAGES: Record<number, string> = {
  7: "7 days in a row! 🎉 A full week.",
  30: "30-day streak! 🔥 A whole month.",
  100: "100 days! 🏆 That's a habit.",
};

function randomBetween(low: number, high: number): number {
  return low + Math.random() * (high - low);
}

/** A short burst of confetti with a message. Just the message if Reduce Motion is on. */
export function celebrate(message: string): void {
  const overlay = create("div", "celebration");
  overlay.setAttribute("role", "status");
  overlay.append(create("p", "celebration-banner", message));
  if (!prefersReducedMotion()) {
    for (let index = 0; index < CONFETTI_COUNT; index += 1) {
      const piece = create("span", "confetti");
      piece.style.setProperty("--x", `${randomBetween(0, 100)}vw`);
      piece.style.setProperty("--drift", `${randomBetween(-80, 80)}px`);
      piece.style.setProperty("--spin", `${randomBetween(-720, 720)}deg`);
      piece.style.setProperty("--delay", `${randomBetween(0, 0.6)}s`);
      piece.style.background = CONFETTI_COLORS[index % CONFETTI_COLORS.length];
      overlay.append(piece);
    }
  }
  document.body.append(overlay);
  window.setTimeout(() => overlay.remove(), CELEBRATION_MS);
}
