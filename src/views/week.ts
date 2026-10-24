import {
  addDays,
  type Day,
  recapShareText,
  startOfWeek,
  weekRecap,
} from "../days";
import { loadEntries } from "../entries";
import { entryCard } from "../entryCard";
import { findPatterns, MIN_DAYS_PER_SIDE, ratedDayCount } from "../patterns";
import { findTag, tagName } from "../tags";
import {
  countUp,
  create,
  element,
  ratingChip,
  ratingClass,
  staggerIn,
} from "../ui";

const SNIPPET_LENGTH = 90;

const weekRange = element<HTMLParagraphElement>("week-range");
const weekHeading = element<HTMLHeadingElement>("week-heading");
const previousButton = element<HTMLButtonElement>("week-previous");
const nextButton = element<HTMLButtonElement>("week-next");
const recapAverage = element<HTMLSpanElement>("recap-average");
const recapDays = element<HTMLElement>("recap-days");
const recapBest = element<HTMLElement>("recap-best");
const recapTag = element<HTMLElement>("recap-tag");
const recapInsight = element<HTMLParagraphElement>("recap-insight");
const recapShare = element<HTMLButtonElement>("recap-share");
const recapStatus = element<HTMLParagraphElement>("recap-status");
const dayList = element<HTMLUListElement>("day-list");
const weekChart = element<HTMLDivElement>("week-chart");
const patternList = element<HTMLUListElement>("pattern-list");
const patternsEmpty = element<HTMLParagraphElement>("patterns-empty");

/** Rated days needed before any comparison can have enough days on both sides. */
const DAYS_FOR_PATTERNS = MIN_DAYS_PER_SIDE * 2;

let weekStart = startOfWeek(new Date());
let shareText = "";

function shortDate(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function snippet(day: Day): string {
  const newest = day.entries[0];
  const text = newest.reflection?.summary ?? newest.text;
  return text.length > SNIPPET_LENGTH
    ? `${text.slice(0, SNIPPET_LENGTH - 1).trimEnd()}…`
    : text;
}

function dayRow(day: Day, today: Date): HTMLLIElement {
  const row = create("li", "day-row");
  const isFuture = day.date > today;
  const label = create("div", "day-label");
  label.append(
    create(
      "span",
      "day-name",
      day.date.toLocaleDateString(undefined, { weekday: "short" }),
    ),
    create("span", "day-number", String(day.date.getDate())),
  );

  if (day.entries.length === 0) {
    row.classList.add("is-empty");
    row.append(
      label,
      create("p", "day-snippet", isFuture ? "Upcoming" : "No entry"),
    );
    return row;
  }

  const details = create("details", "day-details");
  const summary = create("summary");
  const body = create("div", "day-summary-body");
  const tags = [
    ...new Set(day.entries.flatMap((entry) => entry.tags ?? [])),
  ].flatMap((id) => {
    const tag = findTag(id);
    return tag === undefined ? [] : [tag.emoji];
  });
  body.append(create("p", "day-snippet", snippet(day)));
  if (tags.length > 0) {
    body.append(create("p", "day-tags", tags.join(" ")));
  }
  summary.append(label, body);
  summary.append(
    day.rating === null
      ? create("span", "rating-chip unrated", "–")
      : ratingChip(day.rating),
  );
  details.append(summary);
  const expanded = create("div", "day-entries");
  expanded.append(
    ...day.entries.map((entry) => entryCard(entry, { onChange: showWeek })),
  );
  details.append(expanded);
  row.append(details);
  return row;
}

/** Seven bars, one per day, as tall as the day's rating; skipped or unrated days get a stub. */
function renderChart(days: Day[]): void {
  const bars = days.map((day) => {
    const column = create("div", "chart-column");
    const bar = create("div", "chart-bar");
    if (day.rating === null) {
      bar.classList.add("is-empty");
    } else {
      bar.classList.add(ratingClass(day.rating));
      bar.style.height = `${day.rating * 10}%`;
    }
    const track = create("div", "chart-track");
    track.append(bar);
    column.append(
      track,
      create(
        "span",
        "chart-label",
        day.date.toLocaleDateString(undefined, { weekday: "narrow" }),
      ),
    );
    return column;
  });
  staggerIn(bars);
  weekChart.replaceChildren(...bars);
  weekChart.setAttribute(
    "aria-label",
    `Ratings this week: ${days
      .map(
        (day) =>
          `${day.date.toLocaleDateString(undefined, { weekday: "long" })} ${day.rating === null ? "no rating" : `${day.rating} out of 10`}`,
      )
      .join(", ")}`,
  );
}

function renderPatterns(): void {
  const entries = loadEntries(localStorage);
  const patterns = findPatterns(entries);
  const items = patterns.map((pattern) =>
    create("li", "pattern", pattern.text),
  );
  staggerIn(items);
  patternList.replaceChildren(...items);
  patternsEmpty.hidden = patterns.length > 0;
  const rated = ratedDayCount(entries);
  patternsEmpty.textContent =
    rated < DAYS_FOR_PATTERNS
      ? `Patterns show up after about a week of entries. ${rated} rated ${rated === 1 ? "day" : "days"} so far.`
      : "No clear patterns yet. Mention sleep, gym, food, and stress, or tag your days, and they'll show up here.";
}

async function shareRecap(): Promise<void> {
  try {
    if (navigator.share !== undefined) {
      await navigator.share({ title: "My week", text: shareText });
      return;
    }
    await navigator.clipboard.writeText(shareText);
    recapStatus.textContent = "Copied to clipboard ✓";
  } catch (error) {
    if ((error as Error).name !== "AbortError") {
      recapStatus.textContent = "Couldn't share. Try again.";
    }
  }
}

export function showWeek(): void {
  const today = new Date();
  const thisWeek = startOfWeek(today);
  const recap = weekRecap(loadEntries(localStorage), weekStart);
  const isThisWeek = weekStart.getTime() === thisWeek.getTime();

  weekHeading.textContent = isThisWeek
    ? "This week"
    : weekStart.getTime() === addDays(thisWeek, -7).getTime()
      ? "Last week"
      : `Week of ${shortDate(weekStart)}`;
  weekRange.textContent = `${shortDate(weekStart)} – ${shortDate(addDays(weekStart, 6))}`;
  nextButton.disabled = isThisWeek;

  if (recap.averageRating === null) {
    recapAverage.textContent = "–";
  } else {
    countUp(recapAverage, recap.averageRating, 1);
  }
  recapDays.textContent = `${recap.daysJournaled} of 7`;
  recapBest.textContent =
    recap.bestDay === null
      ? "–"
      : `${recap.bestDay.date.toLocaleDateString(undefined, { weekday: "short" })} · ${recap.bestDay.rating}/10`;
  const tag = recap.topTag === null ? undefined : findTag(recap.topTag);
  recapTag.textContent = tag === undefined ? "–" : tagName(tag);
  recapInsight.textContent = recap.insight;
  recapStatus.textContent = "";
  recapShare.disabled = recap.daysJournaled === 0;
  shareText = recapShareText(recap);

  renderChart(recap.days);
  renderPatterns();
  const rows = recap.days.map((day) => dayRow(day, today));
  staggerIn(rows);
  dayList.replaceChildren(...rows);
}

export function initWeek(): void {
  previousButton.addEventListener("click", () => {
    weekStart = addDays(weekStart, -7);
    showWeek();
  });
  nextButton.addEventListener("click", () => {
    weekStart = addDays(weekStart, 7);
    showWeek();
  });
  recapShare.addEventListener("click", () => void shareRecap());
}
