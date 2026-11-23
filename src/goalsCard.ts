import { accountStorageKey } from "./accounts";
import { allPlans, marketDay } from "./dailyPlan";
import { element } from "./dom";
import {
  GOAL_KINDS,
  type GoalKind,
  goalProblem,
  goalProgress,
  goalsHeading,
  loadGoals,
  MAX_GOALS,
  previousGoals,
  saveGoals,
  tradingDays,
} from "./goals";
import { monthName } from "./monthlyReport";
import { accounts, store } from "./store";

const STORAGE_KEY = accountStorageKey("paper-goals-v1", accounts.active);

const TONES: Record<string, string> = {
  hit: "up",
  "on-track": "up",
  close: "warn",
  behind: "down",
  missed: "down",
  waiting: "muted",
};

const STATUS_WORDS: Record<string, string> = {
  hit: "✓ hit",
  "on-track": "on track",
  close: "close",
  behind: "behind",
  missed: "✗ missed",
  waiting: "waiting",
};

/** The Goals card on Home: this month's goals for the account in use, with progress bars. */
export function createGoalsCard() {
  const form = element<HTMLFormElement>("goal-form");
  const kindSelect = element<HTMLSelectElement>("goal-kind");
  const targetInput = element<HTMLInputElement>("goal-target");
  const status = element("goal-status");
  let drawnFrom: [unknown, string] = [null, ""];

  kindSelect.replaceChildren(
    ...GOAL_KINDS.map(({ kind, name }) => new Option(name, kind)),
  );

  const month = () => marketDay(Date.now()).slice(0, 7);
  const goalsNow = () => loadGoals(localStorage, STORAGE_KEY);

  function showTargetField() {
    const unit = GOAL_KINDS.find((k) => k.kind === kindSelect.value)?.unit;
    element("goal-target-field").hidden = unit === "";
    element("goal-target-label").textContent =
      unit === "$" ? "Dollars" : unit === "%" ? "Percent" : "Days";
    targetInput.placeholder = unit === "$" ? "500" : unit === "%" ? "50" : "10";
  }

  function render(force = false) {
    const now = Date.now();
    const thisMonth = month();
    const saved = goalsNow();
    const goals = saved[thisMonth] ?? [];
    const key = `${Math.floor(now / 60_000)} ${JSON.stringify(goals)}`;
    if (!force && drawnFrom[0] === store.account.trades && drawnFrom[1] === key)
      return;
    drawnFrom = [store.account.trades, key];

    element("goals-title").textContent = goalsHeading(thisMonth);
    const { left } = tradingDays(thisMonth, marketDay(now));
    element("goals-days").textContent =
      `${left} trading day${left === 1 ? "" : "s"} left`;
    element("goal-add").hidden = goals.length >= MAX_GOALS || !form.hidden;

    const plans = allPlans(localStorage);
    element("goal-list").replaceChildren(
      ...goals.map((goal) => {
        const progress = goalProgress(
          goal,
          store.account.trades,
          plans,
          thisMonth,
          now,
        );
        const item = document.createElement("li");
        item.className = "goal";
        const top = document.createElement("div");
        top.className = "goal-top";
        const title = document.createElement("span");
        title.textContent = progress.title;
        const value = document.createElement("span");
        value.className = TONES[progress.status];
        value.textContent = `${progress.value} · ${STATUS_WORDS[progress.status]}`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "goal-remove";
        remove.textContent = "×";
        remove.title = "Remove this goal";
        remove.setAttribute("aria-label", `Remove goal: ${progress.title}`);
        remove.addEventListener("click", () => {
          const all = goalsNow();
          all[thisMonth] = (all[thisMonth] ?? []).filter(
            (g) => g.id !== goal.id,
          );
          saveGoals(localStorage, STORAGE_KEY, all);
          render(true);
        });
        top.append(title, value, remove);

        const bar = document.createElement("div");
        bar.className = "goal-bar";
        bar.setAttribute("role", "progressbar");
        bar.setAttribute("aria-label", progress.title);
        bar.setAttribute(
          "aria-valuenow",
          String(Math.round(progress.fraction * 100)),
        );
        const fill = document.createElement("i");
        fill.className = `goal-fill ${TONES[progress.status]}`;
        fill.style.width = `${progress.fraction * 100}%`;
        bar.append(fill);
        if (progress.pace !== null) {
          const tick = document.createElement("span");
          tick.className = "goal-pace";
          tick.style.left = `${progress.pace * 100}%`;
          bar.append(tick);
        }
        item.append(top, bar);
        if (progress.detail) {
          const detail = document.createElement("p");
          detail.className = "muted goal-detail";
          detail.textContent = progress.detail;
          item.append(detail);
        }
        return item;
      }),
    );

    const empty = goals.length === 0 && form.hidden;
    element("goal-empty").hidden = !empty;
    element("goal-empty-text").textContent =
      `Set up to ${MAX_GOALS} goals for ${monthName(thisMonth)}, like a P&L target or a stop on every trade. They fill in from your trades in this account.`;
    const last = previousGoals(saved, thisMonth);
    const copy = element<HTMLButtonElement>("goal-copy");
    copy.hidden = !empty || !last;
    if (last) {
      copy.textContent = `Copy ${monthName(last.month).split(" ")[0]}'s goals`;
    }
  }

  function closeForm() {
    form.hidden = true;
    status.textContent = "";
    render(true);
  }

  element("goal-add").addEventListener("click", () => {
    form.hidden = false;
    // Start on a kind that isn't used yet.
    const used = new Set((goalsNow()[month()] ?? []).map((g) => g.kind));
    kindSelect.value = GOAL_KINDS.find((k) => !used.has(k.kind))?.kind ?? "pnl";
    targetInput.value = "";
    showTargetField();
    render(true);
    kindSelect.focus();
  });
  kindSelect.addEventListener("change", showTargetField);
  element("goal-cancel").addEventListener("click", closeForm);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const kind = kindSelect.value as GoalKind;
    const target =
      kind === "stops" ? 0 : Number(targetInput.value.replace(/[$,%\s]/g, ""));
    const all = goalsNow();
    const list = all[month()] ?? [];
    const problem = goalProblem(kind, target, list);
    if (problem) {
      status.textContent = problem;
      status.className = "order-status error";
      return;
    }
    all[month()] = [...list, { id: `${Date.now()}-${kind}`, kind, target }];
    saveGoals(localStorage, STORAGE_KEY, all);
    closeForm();
  });
  element("goal-copy").addEventListener("click", () => {
    const all = goalsNow();
    const last = previousGoals(all, month());
    if (!last) return;
    all[month()] = last.goals.map((goal) => ({
      ...goal,
      id: `${Date.now()}-${goal.kind}`,
    }));
    saveGoals(localStorage, STORAGE_KEY, all);
    render(true);
  });

  return { render: () => render() };
}
