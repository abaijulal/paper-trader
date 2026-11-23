import {
  allPlans,
  clearPlan,
  type DailyPlan,
  loadPlan,
  marketDay,
  parseSymbols,
  planHistory,
  planStreak,
  previousPlan,
  savePlan,
  scorePlan,
  scoreSummary,
} from "./dailyPlan";
import { element } from "./dom";
import { SETUPS } from "./orders";
import { store } from "./store";

const MARKS = { kept: "✓", broken: "✗", waiting: "…" };
const TONES = { kept: "up", broken: "down", waiting: "muted" };

const dayLabel = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});
/** "Mon, Nov 16" for a YYYY-MM-DD market day. */
const labelOf = (date: string) =>
  dayLabel.format(new Date(`${date}T00:00:00Z`));

const input = (id: string) => element<HTMLInputElement>(id);

/** A whole number 0 or more from a box, null when it's empty; throws with what to fix. */
function optionalNumber(id: string, label: string): number | null {
  const text = input(id).value.trim();
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a number, 0 or more.`);
  }
  return value;
}

/** The "Today's plan" card on Home: write the day's rules, then watch them graded from real trades. */
export function createDailyPlanCard() {
  const form = element<HTMLFormElement>("plan-form");
  const status = element("daily-plan-status");
  const setupSelect = element<HTMLSelectElement>("plan-setup");
  setupSelect.append(
    new Option("Any setup", ""),
    ...SETUPS.map((setup) => new Option(setup, setup)),
  );
  /** True while the form is open, so price ticks don't disturb typing. */
  let editing = false;

  function fillForm(plan: DailyPlan | null) {
    input("plan-symbols").value = plan?.symbols.join(", ") ?? "";
    setupSelect.value = plan?.setup ?? "";
    input("plan-max-trades").value = plan?.maxTrades?.toString() ?? "";
    input("plan-max-loss").value = plan?.maxLoss?.toString() ?? "";
    input("plan-require-stop").checked = plan?.requireStop ?? true;
    input("plan-note").value = plan?.note ?? "";
  }

  function readForm(date: string): DailyPlan {
    const maxTrades = optionalNumber("plan-max-trades", "Max trades");
    if (maxTrades !== null && !Number.isInteger(maxTrades)) {
      throw new Error("Max trades must be a whole number.");
    }
    const typed = input("plan-symbols").value.trim();
    const symbols = parseSymbols(typed);
    if (typed !== "" && symbols.length === 0) {
      throw new Error("Type stocks as tickers, like AAPL, TSLA.");
    }
    return {
      date,
      symbols,
      setup: setupSelect.value,
      maxTrades,
      maxLoss: optionalNumber("plan-max-loss", "Max loss per trade"),
      requireStop: input("plan-require-stop").checked,
      note: input("plan-note").value.trim().slice(0, 200),
    };
  }

  function renderScore(plan: DailyPlan) {
    const score = scorePlan(plan, store.account.trades);
    const summary = element("plan-summary");
    summary.textContent = scoreSummary(score);
    summary.className = `plan-summary ${score.broken > 0 ? "down" : score.kept > 0 && score.opened > 0 ? "up" : ""}`;
    element("plan-rules").replaceChildren(
      ...score.rules.map((rule) => {
        const item = document.createElement("li");
        const mark = document.createElement("span");
        mark.className = `plan-mark ${TONES[rule.status]}`;
        mark.textContent = MARKS[rule.status];
        mark.setAttribute("aria-label", rule.status);
        const name = document.createElement("strong");
        name.textContent = rule.name;
        const detail = document.createElement("span");
        detail.className = "muted";
        detail.textContent = rule.detail;
        item.append(mark, name, detail);
        return item;
      }),
    );
    const note = element("plan-note-shown");
    note.hidden = plan.note === "";
    note.textContent = plan.note ? `“${plan.note}”` : "";
  }

  function renderPrevious(today: string) {
    const earlier = previousPlan(localStorage, today);
    const line = element("plan-previous");
    line.hidden = !earlier;
    if (!earlier) return;
    const score = scorePlan(earlier, store.account.trades);
    line.textContent =
      score.rules.length === 0 || score.opened === 0
        ? `Last plan (${labelOf(earlier.date)}): no trades were made.`
        : `Last plan (${labelOf(earlier.date)}): ${score.kept} of ${score.rules.length} rules kept` +
          (score.broken > 0
            ? `. Broken: ${score.rules
                .filter((rule) => rule.status === "broken")
                .map((rule) => rule.name.toLowerCase())
                .join("; ")}.`
            : ".");
  }

  const MARKS_FOR_DAY = { kept: "✓", broken: "✗", idle: "·" };
  const WORDS_FOR_DAY = {
    kept: "every rule kept",
    broken: "a rule broken",
    idle: "no trades to judge",
  };

  /** The last two weeks of planned days as ✓ ✗ ·, and the streak of days on plan. */
  function renderHistory(today: string) {
    const history = planHistory(
      allPlans(localStorage),
      store.account.trades,
      today,
    );
    const box = element("plan-history");
    box.hidden = history.length === 0;
    if (history.length === 0) return;
    const streak = planStreak(history);
    element("plan-streak").textContent =
      streak === 0
        ? "No streak yet: keep every rule on a day you trade to start one."
        : `🔥 ${streak} planned day${streak === 1 ? "" : "s"} in a row on plan`;
    element("plan-days").replaceChildren(
      ...history.map((day) => {
        const item = document.createElement("li");
        item.className = `plan-day ${day.mark}`;
        item.textContent = MARKS_FOR_DAY[day.mark];
        const label = `${labelOf(day.date)}: ${WORDS_FOR_DAY[day.mark]}${day.mark === "idle" ? "" : ` (${day.kept} of ${day.rules} kept)`}`;
        item.title = label;
        item.setAttribute("aria-label", label);
        return item;
      }),
    );
  }

  function render() {
    const today = marketDay(Date.now());
    renderHistory(today);
    element("daily-plan-date").textContent = labelOf(today);
    const plan = loadPlan(localStorage, today);
    const showForm = editing || !plan;
    form.hidden = !showForm;
    element("plan-score").hidden = showForm;
    element("plan-cancel").hidden = !plan;
    element("plan-intro").hidden = Boolean(plan) && !editing;
    if (plan && !showForm) renderScore(plan);
    renderPrevious(today);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      savePlan(localStorage, readForm(marketDay(Date.now())));
      editing = false;
      status.textContent = "Plan saved. It's graded from your trades today.";
      status.className = "order-status up";
      render();
    } catch (error) {
      status.textContent = (error as Error).message;
      status.className = "order-status error";
    }
  });
  element("plan-edit").addEventListener("click", () => {
    editing = true;
    fillForm(loadPlan(localStorage, marketDay(Date.now())));
    status.textContent = "";
    render();
    input("plan-symbols").focus();
  });
  element("plan-cancel").addEventListener("click", () => {
    editing = false;
    status.textContent = "";
    render();
  });
  element("plan-remove").addEventListener("click", () => {
    clearPlan(localStorage, marketDay(Date.now()));
    editing = false;
    fillForm(null);
    status.textContent = "Today's plan removed.";
    status.className = "order-status";
    render();
  });

  fillForm(null);
  return { render };
}
