import type { Account } from "./portfolio";

/** A scheduled release that can move the whole market. */
export interface EconomicEvent {
  /** The New York date it happens, YYYY-MM-DD. */
  date: string;
  /** New York time. */
  time: string;
  kind: "fed" | "cpi" | "jobs";
  title: string;
  detail: string;
}

/**
 * Official schedules, checked 2026-11-16 against the Federal Reserve
 * (federalreserve.gov/monetarypolicy/fomccalendars.htm) and the Bureau of Labor
 * Statistics (bls.gov/schedule/news_release/cpi.htm and empsit.htm). They run
 * through December 2027; add the next year's dates when they're published.
 * The earlier 2026 dates (for the chart's event flags) were added 2026-11-24
 * from the same Fed page and bls.gov/schedule/2026/home.htm.
 */
const FED_DECISIONS: [date: string, projections: boolean][] = [
  ["2026-01-28", false],
  ["2026-03-18", true],
  ["2026-04-29", false],
  ["2026-06-17", true],
  ["2026-07-29", false],
  ["2026-09-16", true],
  ["2026-10-28", false],
  ["2026-12-09", true],
  ["2027-01-27", false],
  ["2027-03-17", false],
  ["2027-04-28", false],
  ["2027-06-09", false],
  ["2027-07-28", false],
  ["2027-09-15", false],
  ["2027-10-27", false],
  ["2027-11-17", false],
];

/** Release date and the month the numbers describe. */
const CPI_RELEASES: [date: string, month: string][] = [
  ["2026-01-13", "December"],
  ["2026-02-13", "January"],
  ["2026-03-11", "February"],
  ["2026-04-10", "March"],
  ["2026-05-12", "April"],
  ["2026-06-10", "May"],
  ["2026-07-14", "June"],
  ["2026-08-12", "July"],
  ["2026-09-11", "August"],
  ["2026-10-14", "September"],
  ["2026-11-10", "October"],
  ["2026-12-10", "November"],
  ["2027-01-13", "December"],
  ["2027-02-11", "January"],
  ["2027-03-10", "February"],
  ["2027-04-13", "March"],
  ["2027-05-12", "April"],
  ["2027-06-10", "May"],
  ["2027-07-14", "June"],
  ["2027-08-11", "July"],
  ["2027-09-14", "August"],
  ["2027-10-14", "September"],
  ["2027-11-10", "October"],
  ["2027-12-10", "November"],
];

const JOBS_RELEASES: [date: string, month: string][] = [
  ["2026-01-09", "December"],
  ["2026-02-11", "January"],
  ["2026-03-06", "February"],
  ["2026-04-03", "March"],
  ["2026-05-08", "April"],
  ["2026-06-05", "May"],
  ["2026-07-02", "June"],
  ["2026-08-07", "July"],
  ["2026-09-04", "August"],
  ["2026-10-02", "September"],
  ["2026-11-06", "October"],
  ["2026-12-04", "November"],
  ["2027-01-08", "December"],
  ["2027-02-05", "January"],
  ["2027-03-05", "February"],
  ["2027-04-02", "March"],
  ["2027-05-07", "April"],
  ["2027-06-04", "May"],
  ["2027-07-02", "June"],
  ["2027-08-06", "July"],
  ["2027-09-03", "August"],
  ["2027-10-08", "September"],
  ["2027-11-05", "October"],
  ["2027-12-03", "November"],
];

/** Every scheduled event, soonest first. */
export const ECONOMIC_EVENTS: EconomicEvent[] = [
  ...FED_DECISIONS.map(([date, projections]): EconomicEvent => ({
    date,
    time: "2:00 PM",
    kind: "fed",
    title: "Fed rate decision",
    detail: projections
      ? "The Fed decides interest rates and publishes new forecasts, then the chair takes questions at 2:30."
      : "The Fed decides interest rates, then the chair takes questions at 2:30.",
  })),
  ...CPI_RELEASES.map(([date, month]): EconomicEvent => ({
    date,
    time: "8:30 AM",
    kind: "cpi",
    title: "Inflation report (CPI)",
    detail: `How fast prices rose in ${month}. Out before the market opens.`,
  })),
  ...JOBS_RELEASES.map(([date, month]): EconomicEvent => ({
    date,
    time: "8:30 AM",
    kind: "jobs",
    title: "Jobs report",
    detail: `Hiring and unemployment for ${month}. Out before the market opens.`,
  })),
].sort((a, b) => a.date.localeCompare(b.date));

/** Whole days from one YYYY-MM-DD to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

/** Events from `today` through `days` later, soonest first. */
export function upcomingEvents(
  today: string,
  days: number,
  events = ECONOMIC_EVENTS,
): EconomicEvent[] {
  return events.filter((event) => {
    const away = daysBetween(today, event.date);
    return away >= 0 && away <= days;
  });
}

/** The first event on or after `today`, or null when the schedule has run out. */
export function nextEvent(
  today: string,
  events = ECONOMIC_EVENTS,
): EconomicEvent | null {
  return events.find((event) => event.date >= today) ?? null;
}

/** True when the schedule ends within `days`, so it needs next year's dates. */
export function scheduleRunningOut(
  today: string,
  days = 45,
  events = ECONOMIC_EVENTS,
): boolean {
  const last = events[events.length - 1];
  return !last || daysBetween(today, last.date) < days;
}

/** The stocks you'd hold through an event: shares, shorts, and option underlyings. */
export function heldSymbols(account: Account): string[] {
  return [
    ...new Set([
      ...Object.keys(account.positions),
      ...Object.values(account.options).map((option) => option.underlying),
    ]),
  ].sort();
}
