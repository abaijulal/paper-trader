import { cell, element } from "./dom";
import { direction, formatMoney, formatSignedMoney } from "./format";
import {
  dailyResults,
  intensity,
  monthSummary,
  monthWeeks,
  shiftMonth,
  tradeDate,
} from "./pnlCalendar";
import { sideLabel, tradeLabel } from "./portfolio";
import { store } from "./store";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const monthName = (month: string) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const dayName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/** Short money for a calendar square: "+$1.2k", "−$35". */
function compactMoney(amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  const size = Math.abs(amount);
  const text =
    size >= 1000
      ? `$${(size / 1000).toFixed(1)}k`
      : `$${size.toFixed(size >= 100 ? 0 : 2)}`;
  return `${sign}${text}`;
}

/** The Calendar view on Analysis: every day colored by its realized P&L. */
export function createCalendarPanel() {
  const thisMonth = () => tradeDate(Date.now()).slice(0, 7);
  let month = thisMonth();
  let selected: string | null = null;

  function renderDay() {
    const box = element("cal-day");
    box.hidden = selected === null;
    if (!selected) return;
    const date = selected;
    const trades = store.account.trades
      .filter((trade) => tradeDate(trade.time) === date)
      .reverse();
    element("cal-day-title").textContent = dayName(date);
    element("cal-day-trades").replaceChildren(
      ...trades.map((trade) => {
        const row = document.createElement("tr");
        row.append(
          cell(clock.format(trade.time)),
          cell(sideLabel(trade), trade.side === "buy" ? "up" : "down"),
          cell(tradeLabel(trade), "symbol"),
          cell(String(trade.quantity)),
          cell(formatMoney(trade.price)),
          trade.realizedPnl === undefined
            ? cell("—", "muted")
            : cell(
                formatSignedMoney(trade.realizedPnl),
                direction(trade.realizedPnl),
              ),
        );
        return row;
      }),
    );
    element("cal-day-empty").hidden = trades.length > 0;
  }

  function render() {
    const days = dailyResults(store.account.trades);
    const summary = monthSummary(days, month);
    element("cal-month").textContent = monthName(month);
    element<HTMLButtonElement>("cal-next").disabled = month >= thisMonth();
    const total = element("cal-total");
    total.textContent = formatSignedMoney(summary.pnl);
    total.className = direction(summary.pnl);
    element("cal-green").textContent = String(summary.greenDays);
    element("cal-red").textContent = String(summary.redDays);
    element("cal-best").textContent = summary.best
      ? `${compactMoney(summary.best.pnl)} on ${summary.best.date.slice(8).replace(/^0/, "")}`
      : "—";
    element("cal-worst").textContent = summary.worst
      ? `${compactMoney(summary.worst.pnl)} on ${summary.worst.date.slice(8).replace(/^0/, "")}`
      : "—";

    const inMonth = [...days].filter(([date]) => date.startsWith(month));
    const biggest = Math.max(0, ...inMonth.map(([, day]) => Math.abs(day.pnl)));
    const today = tradeDate(Date.now());
    element("cal-body").replaceChildren(
      ...monthWeeks(month).map((week) => {
        const row = document.createElement("tr");
        let weekPnl = 0;
        let weekTraded = false;
        for (const date of week) {
          const td = document.createElement("td");
          if (date) {
            const day = days.get(date);
            const button = document.createElement("button");
            button.type = "button";
            button.className = "cal-day";
            if (date === today) button.classList.add("today");
            if (date === selected) button.setAttribute("aria-pressed", "true");
            const number = document.createElement("span");
            number.className = "cal-number";
            number.textContent = String(Number(date.slice(8)));
            button.append(number);
            if (day) {
              weekTraded = true;
              weekPnl += day.pnl;
              const amount = document.createElement("span");
              amount.className = "cal-pnl";
              if (day.closed > 0) {
                amount.textContent = compactMoney(day.pnl);
                const strength = intensity(day.pnl, biggest);
                const color =
                  day.pnl > 0
                    ? "38, 166, 154"
                    : day.pnl < 0
                      ? "239, 83, 80"
                      : "";
                if (color) {
                  button.style.background = `rgba(${color}, ${(strength * 0.55).toFixed(2)})`;
                }
              } else {
                amount.textContent = "•";
                amount.classList.add("muted");
                amount.title = "Trades, but nothing closed";
              }
              button.append(amount);
            }
            button.setAttribute(
              "aria-label",
              `${dayName(date)}${day ? `: ${day.trades} trade${day.trades === 1 ? "" : "s"}, ${formatSignedMoney(day.pnl)}` : ", no trades"}`,
            );
            button.addEventListener("click", () => {
              selected = selected === date ? null : date;
              render();
            });
            td.append(button);
          }
          row.append(td);
        }
        const weekCell = cell(
          weekTraded ? compactMoney(weekPnl) : "",
          `cal-week ${direction(weekPnl)}`,
        );
        row.append(weekCell);
        return row;
      }),
    );
    element("cal-empty").hidden = inMonth.length > 0;
    renderDay();
  }

  element("cal-head").replaceChildren(
    ...[...WEEKDAYS, "Week"].map((name) => {
      const th = document.createElement("th");
      th.textContent = name;
      return th;
    }),
  );
  element("cal-prev").addEventListener("click", () => {
    month = shiftMonth(month, -1);
    selected = null;
    render();
  });
  element("cal-next").addEventListener("click", () => {
    month = shiftMonth(month, 1);
    selected = null;
    render();
  });

  return { render };
}
