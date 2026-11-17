import { element } from "./dom";
import { shortcutFor, SHORTCUTS } from "./shortcuts";

const click = (id: string) => element(id).click();

/** Keyboard shortcuts for the Trade page, and the list the ? key (or the Keys button) shows. */
export function createShortcutControls(isReplaying: () => boolean) {
  const help = element("shortcuts-help");
  const button = element("shortcuts-button");
  element("shortcuts-list").replaceChildren(
    ...SHORTCUTS.flatMap((shortcut) => {
      const keys = document.createElement("dt");
      keys.textContent = shortcut.keys;
      const does = document.createElement("dd");
      does.textContent = shortcut.does;
      return [keys, does];
    }),
  );

  function showHelp(open: boolean) {
    help.hidden = !open;
    button.setAttribute("aria-pressed", String(open));
  }

  /** Closes whichever panels are open; returns whether anything closed. */
  function closePanels(): boolean {
    let closed = false;
    if (!help.hidden) {
      showHelp(false);
      closed = true;
    }
    for (const [panel, closer] of [
      ["indicators-panel", "indicators-close"],
      ["replay-setup", "replay-setup-close"],
      ["fib-panel", "fib-panel-close"],
    ]) {
      if (!element(panel).hidden) {
        click(closer);
        closed = true;
      }
    }
    return closed;
  }

  document.addEventListener("keydown", (event) => {
    if (element("page-trade").hidden) return;
    const target = event.target instanceof Element ? event.target : null;
    const typing = Boolean(target?.closest("input, select, textarea"));
    const action = shortcutFor({
      key: event.key,
      modified: event.ctrlKey || event.metaKey || event.altKey,
      typing,
      replaying: isReplaying(),
    });
    if (!action) return;
    switch (action.kind) {
      case "timeframe":
        document
          .querySelector<HTMLButtonElement>(
            `[data-timeframe="${action.timeframe}"]`,
          )
          ?.click();
        break;
      case "focus": {
        const id = {
          buy: "buy-button",
          sell: "sell-button",
          shares: "order-quantity",
          search: "symbol-input",
        }[action.target];
        const field = element<HTMLInputElement>(id);
        field.focus();
        if (field instanceof HTMLInputElement) field.select();
        break;
      }
      case "toggle":
        click(`${action.target}-button`);
        break;
      case "zoom":
        click(`zoom-${action.target}`);
        break;
      case "close":
        // Esc first leaves a text box, then closes panels. Other tools
        // (Fib, lines, tips) handle their own Esc.
        if (typing) (target as HTMLElement).blur();
        closePanels();
        return;
      case "help":
        showHelp(help.hidden);
        break;
    }
    event.preventDefault();
  });

  button.addEventListener("click", () => showHelp(help.hidden));
  element("shortcuts-close").addEventListener("click", () => showHelp(false));
}
