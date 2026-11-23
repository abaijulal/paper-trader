import { accountStorageKey } from "./accounts";
import { allPlans, marketDay } from "./dailyPlan";
import { element } from "./dom";
import { direction, formatMoney, formatSignedMoney } from "./format";
import { goalLine, goalProgress, loadGoals } from "./goals";
import { monthlyReport, monthName, reportMonths } from "./monthlyReport";
import { accounts, store } from "./store";

const GOALS_KEY = accountStorageKey("paper-goals-v1", accounts.active);

const percent = (fraction: number | null) =>
  fraction === null ? "—" : `${Math.round(fraction * 100)}%`;

/** A labeled number in the report's top row. */
function figure(name: string, value: string, tone = ""): HTMLDivElement {
  const box = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = name;
  const detail = document.createElement("dd");
  detail.textContent = value;
  if (tone) detail.className = tone;
  box.append(term, detail);
  return box;
}

/** A titled list section, or a line saying there's nothing to show. */
function section(title: string, items: string[], empty: string): HTMLElement {
  const box = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = title;
  box.append(heading);
  if (items.length === 0) {
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent = empty;
    box.append(note);
    return box;
  }
  const list = document.createElement("ul");
  list.append(
    ...items.map((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }),
  );
  box.append(list);
  return box;
}

/** The Month view on Analysis: a one-page report for any month, printable. */
export function createMonthlyReportPanel() {
  const picker = element<HTMLSelectElement>("month-select");
  const body = element("month-body");

  function render() {
    const plans = allPlans(localStorage);
    const current = marketDay(Date.now()).slice(0, 7);
    const months = reportMonths(store.account.trades, plans, current);
    const chosen = months.includes(picker.value) ? picker.value : current;
    picker.replaceChildren(
      ...months.map((month) => new Option(monthName(month), month)),
    );
    picker.value = chosen;

    const report = monthlyReport(store.account.trades, plans, chosen);
    const title = document.createElement("h2");
    title.textContent = `${monthName(chosen)} report`;

    if (report.tradesPlaced === 0 && report.closed === 0) {
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = `No trades in ${monthName(chosen)}. Pick another month, or trade and come back.`;
      body.replaceChildren(title, note);
      return;
    }

    const figures = document.createElement("dl");
    figures.className = "month-figures";
    figures.append(
      figure(
        "Realized P&L",
        formatSignedMoney(report.totalPnl),
        direction(report.totalPnl),
      ),
      figure(
        "Trades closed",
        `${report.closed} (${report.tradesPlaced} orders)`,
      ),
      figure("Win rate", percent(report.winRate)),
      figure(
        "Average win / loss",
        `${report.averageWin === null ? "—" : formatSignedMoney(report.averageWin)} / ${report.averageLoss === null ? "—" : formatSignedMoney(report.averageLoss)}`,
      ),
      figure(
        "Profit factor",
        report.profitFactor === null
          ? report.wins > 0
            ? "No losses"
            : "—"
          : report.profitFactor.toFixed(2),
      ),
      figure(
        "Plan days kept",
        report.plans.kept + report.plans.broken === 0
          ? "—"
          : `${report.plans.kept} of ${report.plans.kept + report.plans.broken}`,
      ),
    );

    const trades = section(
      "Best and worst",
      [
        report.best
          ? `Best: ${report.best.label} ${formatSignedMoney(report.best.pnl)}`
          : "",
        report.worst
          ? `Worst: ${report.worst.label} ${formatSignedMoney(report.worst.pnl)}`
          : "",
      ].filter(Boolean),
      "No closed trades this month.",
    );
    const setups = section(
      "Setups",
      report.setups.map(
        (group) =>
          `${group.name}: ${group.trades} trade${group.trades === 1 ? "" : "s"}, ${percent(group.winRate)} won, ${formatSignedMoney(group.pnl)}`,
      ),
      "No setups tagged on trades closed this month.",
    );
    const mistakes = section(
      "Costliest mistakes",
      report.mistakes.map(
        (row) =>
          `${row.name}: ${row.trades} trade${row.trades === 1 ? "" : "s"}, ${formatSignedMoney(row.pnl)}`,
      ),
      "No mistakes ticked this month. Review closed trades on the Log to add them.",
    );
    const planSection = section(
      "Today's plan",
      report.plans.kept + report.plans.broken + report.plans.idle === 0
        ? []
        : [
            `${report.plans.kept} day${report.plans.kept === 1 ? "" : "s"} every rule kept`,
            `${report.plans.broken} day${report.plans.broken === 1 ? "" : "s"} a rule broken`,
            `${report.plans.idle} planned day${report.plans.idle === 1 ? "" : "s"} without trades`,
          ],
      "No plans written this month.",
    );
    const goalResults = (loadGoals(localStorage, GOALS_KEY)[chosen] ?? []).map(
      (goal) =>
        goalProgress(goal, store.account.trades, plans, chosen, Date.now()),
    );
    const goalsSection = section(
      goalResults.length
        ? `Goals: ${goalResults.filter((g) => g.status === "hit").length} of ${goalResults.length} hit`
        : "Goals",
      goalResults.map(goalLine),
      "No goals set this month. Add some on Home.",
    );
    const footer = document.createElement("p");
    footer.className = "muted month-footer";
    footer.textContent = `Paper Trader practice account · ${formatMoney(store.account.cash)} cash today · a trade counts in the month it closed.`;
    const grid = document.createElement("div");
    grid.className = "month-sections";
    grid.append(goalsSection, trades, setups, mistakes, planSection);
    body.replaceChildren(title, figures, grid, footer);
  }

  picker.addEventListener("change", render);
  element("month-print").addEventListener("click", () => window.print());
  return { render };
}
