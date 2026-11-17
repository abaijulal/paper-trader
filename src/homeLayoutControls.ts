import { element } from "./dom";
import {
  defaultLayout,
  HOME_CARDS,
  type HomeLayout,
  loadLayout,
  moveCard,
  saveLayout,
  setCardShown,
} from "./homeLayout";

/** The Customize panel on Home: hide cards, move them up or down, or reset. */
export function createHomeLayoutControls() {
  const grid = document.querySelector<HTMLElement>("#page-home .home-grid")!;
  const panel = element("home-customize-panel");
  const button = element("home-customize");
  const list = element("home-card-list");
  const cards = new Map(
    HOME_CARDS.map((card) => [
      card.id,
      grid.querySelector<HTMLElement>(card.selector)!,
    ]),
  );
  let layout = loadLayout(localStorage);

  /** Puts the cards in order (after the panel) and switches hidden ones off. */
  function apply() {
    for (const id of layout.order) {
      const card = cards.get(id)!;
      grid.append(card);
      card.classList.toggle("home-card-off", layout.hidden.includes(id));
    }
  }

  function change(next: HomeLayout, focusId?: string) {
    layout = next;
    saveLayout(localStorage, layout);
    apply();
    renderList();
    if (focusId) document.getElementById(focusId)?.focus();
  }

  function renderList() {
    list.replaceChildren(
      ...layout.order.map((id, index) => {
        const { name } = HOME_CARDS.find((card) => card.id === id)!;
        const item = document.createElement("li");
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.id = `home-show-${id}`;
        box.checked = !layout.hidden.includes(id);
        box.addEventListener("change", () =>
          change(setCardShown(layout, id, box.checked), box.id),
        );
        label.append(box, name);
        const arrow = (step: -1 | 1) => {
          const move = document.createElement("button");
          move.type = "button";
          move.className = "ghost-button";
          move.id = `home-move-${id}-${step < 0 ? "up" : "down"}`;
          move.textContent = step < 0 ? "↑" : "↓";
          move.setAttribute(
            "aria-label",
            `Move ${name} ${step < 0 ? "up" : "down"}`,
          );
          move.disabled =
            step < 0 ? index === 0 : index === layout.order.length - 1;
          move.addEventListener("click", () => {
            const moved = moveCard(layout, id, step);
            const stillRoom =
              step < 0
                ? moved.order.indexOf(id) > 0
                : moved.order.indexOf(id) < moved.order.length - 1;
            // Keep the keyboard on the same arrow, or the other one at an end.
            change(
              moved,
              stillRoom
                ? move.id
                : `home-move-${id}-${step < 0 ? "down" : "up"}`,
            );
          });
          return move;
        };
        item.append(label, arrow(-1), arrow(1));
        return item;
      }),
    );
  }

  function open(show: boolean) {
    panel.hidden = !show;
    button.setAttribute("aria-expanded", String(show));
    if (show) renderList();
  }

  button.addEventListener("click", () => open(panel.hidden));
  element("home-customize-done").addEventListener("click", () => {
    open(false);
    button.focus();
  });
  element("home-customize-reset").addEventListener("click", () =>
    change(defaultLayout(), "home-customize-reset"),
  );
  apply();
}
