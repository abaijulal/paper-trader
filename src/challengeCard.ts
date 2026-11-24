import { accountStorageKey } from "./accounts";
import {
  advanceChallenge,
  type Challenge,
  CHALLENGE_LEVELS,
  type ChallengeLevel,
  challengeProgress,
  giveUp,
  loadChallenges,
  saveChallenges,
  startChallenge,
} from "./challenge";
import { cell, element } from "./dom";
import { equity } from "./portfolio";
import { accounts, store } from "./store";

const pct = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;
const shortDate = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

/**
 * The Prop firm challenge card on Home: pick a level and start, then four
 * bars track the target and the limits until it passes or fails. Saved per
 * paper account.
 */
export function createChallengeCard() {
  const key = accountStorageKey("paper-challenge-v1", accounts.active);
  let challenges = loadChallenges(localStorage, key);
  let confirmingGiveUp = false;
  /** After Start another: show the level picker instead of the last result. */
  let choosingLevel = false;

  const current = (): Challenge | undefined => challenges[0];
  const inPlay = () => {
    const first = current();
    return first && !first.outcome ? first : undefined;
  };

  function save(next: Challenge[]) {
    challenges = next;
    saveChallenges(localStorage, challenges, key);
  }

  function renderLevels() {
    element("challenge-levels").replaceChildren(
      ...(Object.keys(CHALLENGE_LEVELS) as ChallengeLevel[]).map((level) => {
        const rules = CHALLENGE_LEVELS[level];
        const button = document.createElement("button");
        button.type = "button";
        button.className = "challenge-level";
        const name = document.createElement("strong");
        name.textContent = rules.name;
        const about = document.createElement("small");
        about.textContent = `+${pct(rules.target)} target · ${pct(rules.maxDrawdown)} max drawdown · ${pct(rules.dailyLoss)} a day · ${rules.days} days`;
        button.append(name, about);
        button.addEventListener("click", () => {
          const value = equity(store.account, store.prices);
          save([startChallenge(level, value, Date.now()), ...challenges]);
          choosingLevel = false;
          render();
        });
        return button;
      }),
    );
  }

  function rule(
    name: string,
    detail: string,
    share: number,
    tone: string,
  ): HTMLLIElement {
    const item = document.createElement("li");
    item.className = "goal";
    const top = document.createElement("div");
    top.className = "goal-top";
    const label = document.createElement("span");
    label.textContent = name;
    const value = document.createElement("span");
    value.className = "muted";
    value.textContent = detail;
    top.append(label, value);
    const bar = document.createElement("div");
    bar.className = "goal-bar";
    const fill = document.createElement("span");
    fill.className = `goal-fill ${tone}`;
    fill.style.width = `${Math.round(share * 100)}%`;
    bar.append(fill);
    item.append(top, bar);
    return item;
  }

  /** Green under half the limit, yellow past half, red past 80%. */
  const limitTone = (share: number) =>
    share >= 0.8 ? "down" : share >= 0.5 ? "warn" : "up";

  function renderLive(challenge: Challenge) {
    const rules = CHALLENGE_LEVELS[challenge.level];
    const progress = challengeProgress(challenge, Date.now());
    element("challenge-subtitle").textContent = challenge.outcome
      ? `${rules.name} · ${shortDate.format(challenge.startedAt)}–${shortDate.format(challenge.endedAt ?? Date.now())}`
      : `${rules.name} · day ${progress.day} of ${rules.days}`;
    element("challenge-rules").replaceChildren(
      rule(
        "Profit target",
        `${progress.gain >= 0 ? "+" : "−"}${pct(Math.abs(progress.gain))} of +${pct(rules.target)}`,
        progress.toTarget,
        "up",
      ),
      rule(
        "Max drawdown (from your high)",
        `${pct(progress.drawdown)} of ${pct(rules.maxDrawdown)} allowed`,
        progress.toDrawdownLimit,
        limitTone(progress.toDrawdownLimit),
      ),
      rule(
        "Daily loss limit",
        `${pct(progress.dayLoss)} of ${pct(rules.dailyLoss)} today`,
        progress.toDailyLimit,
        limitTone(progress.toDailyLimit),
      ),
      rule(
        "Days left",
        `${progress.daysLeft} of ${rules.days}`,
        progress.daysLeft / rules.days,
        progress.daysLeft <= 3 ? "warn" : "",
      ),
    );
    const banner = element("challenge-banner");
    banner.hidden = !challenge.outcome;
    banner.dataset.outcome = challenge.outcome ?? "";
    banner.textContent =
      challenge.outcome === "passed"
        ? `🎉 PASSED. ${challenge.reason} A real firm would fund you now.`
        : challenge.outcome === "failed"
          ? `❌ FAILED. ${challenge.reason}`
          : "";
  }

  function renderHistory() {
    const finished = challenges.filter((item) => item.outcome);
    element("challenge-past").hidden = finished.length === 0;
    element("challenge-history").replaceChildren(
      ...finished.map((item) => {
        const row = document.createElement("tr");
        row.append(
          cell(shortDate.format(item.startedAt)),
          cell(CHALLENGE_LEVELS[item.level].name),
          cell(
            item.outcome === "passed" ? "Passed" : "Failed",
            item.outcome === "passed" ? "up" : "down",
          ),
          cell(item.reason ?? "", "muted"),
        );
        return row;
      }),
    );
  }

  function render() {
    const live = inPlay();
    if (live) {
      // Check every value since the last look, plus the account right now.
      const now = Date.now();
      const values = [
        ...store.history,
        { time: now, value: equity(store.account, store.prices) },
      ];
      const next = advanceChallenge(live, values, now);
      if (next !== live) save([next, ...challenges.slice(1)]);
    }
    const shown = current();
    const showLive = shown !== undefined && (!shown.outcome || !choosingLevel);
    element("challenge-setup").hidden = showLive;
    element("challenge-live").hidden = !showLive;
    element("challenge-again").hidden = !shown?.outcome;
    const giveUpButton = element("challenge-give-up");
    giveUpButton.hidden = !inPlay();
    giveUpButton.textContent = confirmingGiveUp
      ? "Sure? Click again to end"
      : "End challenge";
    if (showLive && shown) renderLive(shown);
    else element("challenge-subtitle").textContent = "";
    renderHistory();
  }

  element("challenge-again").addEventListener("click", () => {
    choosingLevel = true;
    render();
  });
  element("challenge-give-up").addEventListener("click", () => {
    const live = inPlay();
    if (!live) return;
    if (!confirmingGiveUp) {
      confirmingGiveUp = true;
      render();
      return;
    }
    confirmingGiveUp = false;
    save([giveUp(live, Date.now()), ...challenges.slice(1)]);
    render();
  });

  renderLevels();

  return {
    render,
  };
}
