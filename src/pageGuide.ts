import {
  adviceFor,
  loadHidden,
  loadMode,
  type Mode,
  PAGE_GUIDES,
  saveHidden,
  saveMode,
} from "./beginnerGuide";
import { element } from "./dom";
import { onStoreChange, store } from "./store";

/**
 * The Beginner / Advanced switch in the top bar and the guide card under it.
 * Call `show` with the page name whenever the page changes.
 */
export function createPageGuide(onModeChange: (mode: Mode) => void): {
  show(page: string): void;
} {
  let mode: Mode = loadMode(localStorage);
  const hidden = loadHidden(localStorage);
  let page = "";

  const card = element("page-guide");
  const title = element("page-guide-title");
  const body = element("page-guide-body");
  const adviceList = element("page-guide-advice");
  const beginnerButton = element("mode-beginner");
  const advancedButton = element("mode-advanced");

  function render() {
    beginnerButton.setAttribute("aria-pressed", String(mode === "beginner"));
    advancedButton.setAttribute("aria-pressed", String(mode === "advanced"));
    const guide = PAGE_GUIDES[page];
    card.hidden = mode !== "beginner" || !guide || hidden.has(page);
    if (card.hidden) return;
    title.textContent = guide.title;
    body.textContent = guide.text;
    const advice = adviceFor(page, store.account);
    adviceList.hidden = advice.length === 0;
    adviceList.replaceChildren(
      ...advice.map((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
      }),
    );
  }

  function setMode(next: Mode) {
    mode = next;
    saveMode(localStorage, mode);
    // Turning Beginner on brings back any cards hidden earlier.
    if (mode === "beginner") {
      hidden.clear();
      saveHidden(localStorage, hidden);
    }
    render();
    onModeChange(mode);
  }

  beginnerButton.addEventListener("click", () => setMode("beginner"));
  advancedButton.addEventListener("click", () => setMode("advanced"));
  element("page-guide-hide").addEventListener("click", () => {
    hidden.add(page);
    saveHidden(localStorage, hidden);
    render();
  });

  // Advice depends on trades, not prices, so skip the price ticks.
  let lastAccount = store.account;
  onStoreChange(() => {
    if (store.account === lastAccount) return;
    lastAccount = store.account;
    render();
  });

  return {
    show(next: string) {
      page = next;
      render();
    },
  };
}
