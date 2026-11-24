import { playSound } from "./sounds";
import { element, showToast } from "./dom";
import { loadMode, type Mode } from "./beginnerGuide";
import { onStoreChange, store } from "./store";
import {
  isLocked,
  LEVELS,
  levelProgress,
  PAGE_TIERS,
  type Tier,
  UNLOCKS_EVENT,
} from "./unlocks";

/**
 * What Beginner hides until each level, found by selector (and widened to an
 * enclosing element with `closest`, so a field's label hides with it).
 * Elements made later in code carry `data-unlock` themselves.
 */
const FEATURE_TIERS: Array<{ selector: string; closest?: string; tier: Tier }> =
  [
    ...Object.entries(PAGE_TIERS).map(([page, tier]) => ({
      selector: `[data-page="${page}"]`,
      tier,
    })),
    // Level 2: chart tools
    { selector: "#indicators-button", tier: 2 },
    { selector: "#watchlist-button", tier: 2 },
    { selector: "#watch-panel", tier: 2 },
    { selector: "#order-type-row", tier: 2 },
    { selector: "#ticket-target", closest: "label", tier: 2 },
    { selector: "#tab-orders", tier: 2 },
    { selector: ".candle-style", tier: 2 },
    { selector: "#trend-strip", tier: 2 },
    { selector: "#tab-news", tier: 2 },
    { selector: "#tab-about", tier: 2 },
    { selector: "#earnings-card", tier: 2 },
    { selector: "#events-card", tier: 2 },
    // Level 3: trader
    { selector: ".stop-kind-row", tier: 3 },
    { selector: "#size-calc", tier: 3 },
    { selector: "#ticket-setup", closest: "label", tier: 3 },
    { selector: "#ticket-reason", closest: "label", tier: 3 },
    { selector: ".ticket-mood", tier: 3 },
    { selector: ".ticket-checklist", tier: 3 },
    { selector: "#tab-alerts", tier: 3 },
    { selector: "#lines-button", closest: ".tool-group", tier: 3 },
    { selector: "#weekly-review", tier: 3 },
    { selector: "#challenge-card", tier: 3 },
    { selector: "#daily-plan", tier: 3 },
    // Level 4: explorer
    { selector: "#compare-button", closest: ".lines-tool", tier: 4 },
    { selector: "#replay-button", closest: ".tool-group", tier: 4 },
    { selector: "#shortcuts-button", closest: ".tool-group", tier: 4 },
    { selector: "#analysis-tab-replays", tier: 4 },
    { selector: "#analysis-tab-month", tier: 3 },
    { selector: ".layout-switch", tier: 4 },
  ];

const TIERS: Tier[] = [2, 3, 4, "advanced"];

export interface Unlocks {
  /** Whether Beginner hides this page right now. */
  pageLocked(page: string): boolean;
  /** Whether Beginner hides things of this tier right now. */
  locked(tier: Tier): boolean;
  setMode(mode: Mode): void;
}

/**
 * Beginner's levels on the page: hides locked features (body classes and a
 * CSS rule), keeps the Next unlock card on Home current, and announces each
 * new level. `onChange` runs after every change, so pages can react.
 */
export function createUnlocks(onChange: () => void): Unlocks {
  let mode: Mode = loadMode(localStorage);
  let progress = levelProgress(store.account);

  for (const { selector, closest, tier } of FEATURE_TIERS) {
    document.querySelectorAll(selector).forEach((found) => {
      const target = closest ? (found.closest(closest) ?? found) : found;
      target.setAttribute("data-unlock", String(tier));
    });
  }

  const locked = (tier: Tier) => isLocked(tier, mode, progress.level);

  function renderCard() {
    const card = element("unlock-card");
    card.hidden = mode !== "beginner";
    if (card.hidden) return;
    const current = LEVELS[progress.level - 1];
    element("unlock-level").textContent =
      `Beginner · Level ${current.level} of ${LEVELS.length}: ${current.name}`;
    const { next } = progress;
    if (!next) {
      element("unlock-heading").textContent =
        "Everything for beginners is unlocked";
      element("unlock-text").textContent =
        "Options and short selling are in Advanced (top bar) when you're ready.";
      element("unlock-fill").style.width = "100%";
      element("unlock-count").textContent = "";
      return;
    }
    element("unlock-heading").textContent = `Next unlock: ${next.level.name}`;
    element("unlock-text").textContent =
      `${next.level.goal} to unlock ${next.level.unlocks}.`;
    element("unlock-fill").style.width =
      `${Math.round((next.done / next.needed) * 100)}%`;
    element("unlock-count").textContent = `${next.done} of ${next.needed}`;
  }

  function apply(notify = true) {
    for (const tier of TIERS) {
      document.body.classList.toggle(`locked-${tier}`, locked(tier));
    }
    renderCard();
    window.dispatchEvent(new Event(UNLOCKS_EVENT));
    if (notify) onChange();
  }

  // Levels depend on trades, not prices, so skip the price ticks.
  let lastAccount = store.account;
  onStoreChange(() => {
    if (store.account === lastAccount) return;
    lastAccount = store.account;
    const before = progress.level;
    progress = levelProgress(store.account);
    if (progress.level === before) return;
    if (mode === "beginner" && progress.level > before) {
      const level = LEVELS[progress.level - 1];
      showToast(
        `🔓 Unlocked: ${level.name}. You can now use ${level.unlocks}.`,
        "up",
        "celebrate",
      );
      playSound("badge");
    }
    apply();
  });

  apply(false);
  return {
    pageLocked: (page) => page in PAGE_TIERS && locked(PAGE_TIERS[page]),
    locked,
    setMode(next) {
      mode = next;
      apply();
    },
  };
}
