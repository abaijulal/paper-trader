import {
  BADGES,
  type BadgeFacts,
  loadEarned,
  loadExtraFacts,
  newBadges,
  saveEarned,
} from "./badges";
import { loadMatches } from "./botRival";
import { loadDailyResults } from "./dailyChart";
import { element, showToast } from "./dom";
import { playSound } from "./sounds";
import { loadStats } from "./guessGame";
import { HARD_STATS_KEY } from "./patternQuiz";
import { store } from "./store";

/** Gathers everything badges are judged on from the account and saved games. */
function gatherFacts(): BadgeFacts {
  return {
    trades: store.account.trades,
    daily: loadDailyResults(localStorage),
    endless: loadStats(localStorage),
    hardPatterns: loadStats(localStorage, HARD_STATS_KEY),
    botMatches: loadMatches(localStorage),
    ...loadExtraFacts(localStorage),
  };
}

const earned = loadEarned(localStorage);

/**
 * Awards any badges now earned. With `announce`, each new one pops up a
 * notice; the first check when the app opens stays quiet.
 */
export function checkBadges(announce: boolean): void {
  const found = newBadges(gatherFacts(), earned);
  if (found.length === 0) return;
  for (const badge of found) {
    earned.add(badge.id);
    if (announce) {
      showToast(
        `${badge.icon} Badge earned: ${badge.title}`,
        "up",
        "celebrate",
      );
      playSound("badge");
    }
  }
  saveEarned(localStorage, earned);
  renderBadges();
}

/** Draws the badge grid on Start here: earned ones in color, the rest locked. */
export function renderBadges(): void {
  element("badge-progress").textContent =
    `${earned.size} of ${BADGES.length} earned`;
  element("badge-grid").replaceChildren(
    ...BADGES.map((badge) => {
      const has = earned.has(badge.id);
      const tile = document.createElement("li");
      tile.className = has ? "badge earned" : "badge";
      const icon = document.createElement("span");
      icon.className = "badge-icon";
      icon.textContent = badge.icon;
      icon.setAttribute("aria-hidden", "true");
      const text = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = badge.title;
      const how = document.createElement("span");
      how.className = "muted";
      how.textContent = has ? `✓ ${badge.how}` : badge.how;
      text.append(title, how);
      tile.append(icon, text);
      tile.setAttribute(
        "aria-label",
        `${badge.title}: ${has ? "earned" : "not earned yet"}. ${badge.how}`,
      );
      return tile;
    }),
  );
}
