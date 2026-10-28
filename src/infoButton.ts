import type { Guide } from "./guides";

/** The explanation that is open right now; only one is shown at a time. */
let open: { button: HTMLButtonElement; panel: HTMLElement } | null = null;

function close() {
  if (!open) return;
  open.panel.remove();
  open.button.setAttribute("aria-expanded", "false");
  open = null;
}

document.addEventListener("click", (event) => {
  const target = event.target as Node;
  if (open && !open.panel.contains(target) && !open.button.contains(target)) {
    close();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") close();
});

function renderGuide(guide: Guide): HTMLElement {
  const panel = document.createElement("div");
  panel.className = "info-panel";
  panel.setAttribute("role", "note");
  const title = document.createElement("strong");
  title.textContent = guide.title;
  const list = document.createElement("dl");
  for (const point of guide.points) {
    const heading = document.createElement("dt");
    heading.textContent = point.heading;
    const text = document.createElement("dd");
    text.textContent = point.text;
    list.append(heading, text);
  }
  panel.append(title, list);
  return panel;
}

/**
 * A small ⓘ button that shows a beginner explanation right after `placeAfter`.
 * Clicking it again, clicking elsewhere, or pressing Escape closes it.
 */
export function infoButton(
  name: string,
  guide: () => Guide,
  placeAfter: () => HTMLElement,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "info-button";
  button.textContent = "i";
  button.title = `What is ${name}?`;
  button.setAttribute("aria-label", `What is ${name}?`);
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", (event) => {
    // Inside a label, a click would otherwise also tick its checkbox.
    event.preventDefault();
    const wasOpen = open?.button === button;
    close();
    if (wasOpen) return;
    const panel = renderGuide(guide());
    placeAfter().after(panel);
    button.setAttribute("aria-expanded", "true");
    open = { button, panel };
  });
  return button;
}
