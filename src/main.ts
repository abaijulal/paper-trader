import "./style.css";
import { initAsk, showAsk } from "./views/ask";
import { initCalendar, showCalendar } from "./views/calendar";
import { initToday, showToday } from "./views/today";
import { initWeek, showWeek } from "./views/week";
import { initWelcome } from "./welcome";

/** Each screen, and how to redraw it when it's opened (entries may have changed elsewhere). */
const VIEWS: Record<string, () => void> = {
  today: showToday,
  week: showWeek,
  calendar: showCalendar,
  ask: showAsk,
};

function currentViewName(): string {
  const name = window.location.hash.slice(1);
  return name in VIEWS ? name : "today";
}

function showCurrentView(): void {
  const name = currentViewName();
  for (const viewName of Object.keys(VIEWS)) {
    const view = document.getElementById(`view-${viewName}`);
    if (view !== null) {
      view.hidden = viewName !== name;
    }
  }
  document.querySelectorAll<HTMLAnchorElement>(".tab").forEach((tab) => {
    if (tab.dataset.view === name) {
      tab.setAttribute("aria-current", "page");
    } else {
      tab.removeAttribute("aria-current");
    }
  });
  VIEWS[name]();
  window.scrollTo(0, 0);
}

initToday();
initWeek();
initCalendar();
initAsk();
window.addEventListener("hashchange", showCurrentView);
showCurrentView();
initWelcome();
