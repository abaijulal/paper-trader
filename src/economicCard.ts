import { marketDay } from "./dailyPlan";
import { element } from "./dom";
import {
  daysBetween,
  type EconomicEvent,
  heldSymbols,
  nextEvent,
  scheduleRunningOut,
  upcomingEvents,
} from "./economicCalendar";
import { store } from "./store";

/** How far ahead the card looks. */
const WINDOW_DAYS = 30;
/** Holding positions this close to an event earns a warning. */
const WARN_DAYS = 3;

const dayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});

const dateText = (date: string) =>
  dayFormat.format(new Date(`${date}T00:00:00Z`));

function awayText(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

const ICONS: Record<EconomicEvent["kind"], string> = {
  fed: "🏛",
  cpi: "🛒",
  jobs: "💼",
};

/** The Market events card on Home: Fed decisions, inflation, and jobs reports coming up. */
export function createEconomicCard() {
  const list = element("events-list");
  const empty = element("events-empty");
  /** Redraw only when the day or what's held changes, not on every price tick. */
  let drawnKey = "";

  function render() {
    const today = marketDay(Date.now());
    const held = heldSymbols(store.account);
    const key = `${today}|${held.join()}`;
    if (key === drawnKey) return;
    drawnKey = key;

    const events = upcomingEvents(today, WINDOW_DAYS);
    list.replaceChildren(
      ...events.map((event) => {
        const days = daysBetween(today, event.date);
        const item = document.createElement("li");
        item.className = `event event-${event.kind}`;
        const icon = document.createElement("span");
        icon.className = "event-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = ICONS[event.kind];
        const title = document.createElement("strong");
        title.textContent = event.title;
        const when = document.createElement("span");
        when.className = days <= 1 ? "event-when warn" : "event-when muted";
        when.textContent = `${dateText(event.date)}, ${event.time} New York · ${awayText(days)}`;
        const detail = document.createElement("span");
        detail.className = "muted event-detail";
        detail.textContent = event.detail;
        item.append(icon, title, when, detail);
        if (held.length > 0 && days <= WARN_DAYS) {
          const warning = document.createElement("span");
          warning.className = "event-warning";
          const names =
            held.length <= 4
              ? held.join(", ")
              : `${held.slice(0, 4).join(", ")} and ${held.length - 4} more`;
          warning.textContent = `⚠ You hold ${names}. Prices can jump the moment this comes out; check your stops.`;
          item.append(warning);
        }
        return item;
      }),
    );

    const next = nextEvent(today);
    empty.hidden = events.length > 0;
    empty.textContent = next
      ? `Nothing in the next ${WINDOW_DAYS} days. Next: ${next.title.toLowerCase()} on ${dateText(next.date)} (${awayText(daysBetween(today, next.date))}).`
      : "The schedule has run out. It needs next year's dates from the Fed and the Bureau of Labor Statistics.";
    element("events-stale").hidden = !next || !scheduleRunningOut(today);
  }

  return { render };
}
