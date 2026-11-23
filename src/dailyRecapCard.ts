import { loadPlan, marketDay } from "./dailyPlan";
import { dailyRecap, hideRecap, recapHidden } from "./dailyRecap";
import { element } from "./dom";
import { direction, formatSignedMoney } from "./format";
import { store } from "./store";
import type { ClosedTrade } from "./tradeStats";

/** One labeled number, styled like the weekly review's. */
function number(name: string, value: string, className = "") {
  const box = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = name;
  const detail = document.createElement("dd");
  detail.textContent = value;
  if (className) detail.className = className;
  box.append(term, detail);
  return box;
}

/** "Fri, Nov 20" for a New York date. */
const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** The "Today's recap" card on Home: shown on days you trade, until hidden. */
export function createDailyRecapCard() {
  const card = element("daily-recap");
  let shownDate = "";
  /** What it was last drawn from; prices tick often, but the recap only follows trades, the plan, and the clock. */
  let drawnFrom: [unknown, string] = [null, ""];

  function render() {
    const now = Date.now();
    const plan = loadPlan(localStorage, marketDay(now));
    const key = `${Math.floor(now / 60_000)} ${JSON.stringify(plan)} ${recapHidden(localStorage, marketDay(now))}`;
    if (drawnFrom[0] === store.account.trades && drawnFrom[1] === key) return;
    drawnFrom = [store.account.trades, key];
    const recap = dailyRecap(store.account.trades, plan, now);
    card.hidden = !recap || recapHidden(localStorage, recap.date);
    if (!recap || card.hidden) return;
    shownDate = recap.date;
    element("daily-recap-title").textContent = recap.final
      ? "Today's recap"
      : "Today so far";
    element("daily-recap-date").textContent =
      `${dayLabel(recap.date)} · ${recap.final ? "market closed" : "updates as you trade"}`;

    const tradeText = (trade: ClosedTrade) =>
      `${trade.label} ${formatSignedMoney(trade.pnl)}`;
    element("daily-recap-numbers").replaceChildren(
      recap.closed === 0
        ? number("Day P&L", "Nothing closed")
        : number("Day P&L", formatSignedMoney(recap.pnl), direction(recap.pnl)),
      number(
        "Trades",
        `${recap.trades} · ${recap.wins} of ${recap.closed} closed won`,
      ),
      number(
        "Plan",
        recap.plan?.text ?? "No plan today",
        recap.plan ? (recap.plan.kept ? "up" : "down") : "",
      ),
      number(
        "vs your average day",
        recap.vsAverage === null
          ? "—"
          : `${formatSignedMoney(recap.vsAverage)} ${recap.vsAverage >= 0 ? "better" : "worse"}`,
        recap.vsAverage === null ? "" : direction(recap.vsAverage),
      ),
    );
    element("daily-recap-trades").textContent = [
      recap.best ? `Best ${tradeText(recap.best)}` : "",
      recap.worst ? `Worst ${tradeText(recap.worst)}` : "",
      recap.mistakes.length
        ? `Mistakes ticked: ${recap.mistakes.map((m) => (m.count > 1 ? `${m.name} ×${m.count}` : m.name)).join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    element("daily-recap-focus").textContent =
      `${recap.final ? "Work on tomorrow" : "Watch for"}: ${recap.focus}`;
  }

  element("daily-recap-hide").addEventListener("click", () => {
    hideRecap(localStorage, shownDate);
    card.hidden = true;
  });
  element("daily-recap-log").addEventListener("click", () => {
    location.hash = "#log";
  });

  return { render };
}
