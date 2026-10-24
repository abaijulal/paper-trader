import { dayKey, dayOf, groupByDay, monthCells, startOfDay } from "../days";
import { type JournalEntry, loadEntries } from "../entries";
import { entryCard } from "../entryCard";
import { create, element, ratingClass, staggerIn } from "../ui";

const heading = element<HTMLHeadingElement>("calendar-heading");
const previousButton = element<HTMLButtonElement>("month-previous");
const nextButton = element<HTMLButtonElement>("month-next");
const grid = element<HTMLDivElement>("calendar-grid");
const dayDetail = element<HTMLElement>("day-detail");

let shownMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedKey = dayKey(new Date());

function longDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function renderDayDetail(date: Date, entries: JournalEntry[]): void {
  const title = create("h2", "small-heading", longDate(date));
  if (entries.length === 0) {
    dayDetail.replaceChildren(
      title,
      create("p", "empty", "No entry on this day."),
    );
    return;
  }
  dayDetail.replaceChildren(
    title,
    ...entries.map((entry) => entryCard(entry, { onChange: showCalendar })),
  );
}

export function showCalendar(): void {
  const byDay = groupByDay(loadEntries(localStorage));
  const today = startOfDay(new Date());
  heading.textContent = shownMonth.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  nextButton.disabled =
    shownMonth.getFullYear() === today.getFullYear() &&
    shownMonth.getMonth() === today.getMonth();

  const cells = monthCells(shownMonth.getFullYear(), shownMonth.getMonth()).map(
    (date) => {
      if (date === null) {
        return create("span", "calendar-cell is-blank");
      }
      const day = dayOf(date, byDay);
      const cell = create("button", "calendar-cell", String(date.getDate()));
      cell.type = "button";
      if (day.rating !== null) {
        cell.classList.add("has-rating", ratingClass(day.rating));
      } else if (day.entries.length > 0) {
        cell.classList.add("unrated");
      }
      if (day.key === dayKey(today)) {
        cell.classList.add("is-today");
      }
      if (day.key === selectedKey) {
        cell.classList.add("is-selected");
      }
      cell.disabled = date > today;
      cell.setAttribute(
        "aria-label",
        `${longDate(date)}${day.rating === null ? "" : `, rated ${day.rating} out of 10`}${day.entries.length === 0 ? ", no entry" : ""}`,
      );
      cell.addEventListener("click", () => {
        selectedKey = day.key;
        grid
          .querySelectorAll(".is-selected")
          .forEach((selected) => selected.classList.remove("is-selected"));
        cell.classList.add("is-selected");
        renderDayDetail(date, day.entries);
      });
      return cell;
    },
  );
  staggerIn(cells);
  grid.replaceChildren(...cells);

  const selectedDate = findSelectedDate();
  if (selectedDate === null) {
    dayDetail.replaceChildren(
      create("p", "muted", "Tap a day to see what you wrote."),
    );
  } else {
    renderDayDetail(selectedDate, byDay.get(selectedKey) ?? []);
  }
}

/** The selected day as a date, if it falls in the month being shown. */
function findSelectedDate(): Date | null {
  const [year, month, day] = selectedKey.split("-").map(Number);
  if (
    year !== shownMonth.getFullYear() ||
    month - 1 !== shownMonth.getMonth()
  ) {
    return null;
  }
  return new Date(year, month - 1, day);
}

function moveMonth(change: number): void {
  shownMonth = new Date(
    shownMonth.getFullYear(),
    shownMonth.getMonth() + change,
    1,
  );
  showCalendar();
}

export function initCalendar(): void {
  previousButton.addEventListener("click", () => moveMonth(-1));
  nextButton.addEventListener("click", () => moveMonth(1));
}
