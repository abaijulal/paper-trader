/**
 * The US stock market's sessions, New York time: pre-market 4:00–9:30 AM,
 * regular hours 9:30 AM–4:00 PM, after hours 4:00–8:00 PM. On early-close
 * days regular hours end at 1:00 PM and after hours at 5:00 PM.
 *
 * Holidays and early closes are from the NYSE's calendar
 * (nyse.com/markets/hours-calendars), checked 2026-11-22. They run through
 * 2028; later years count only weekends until they're added.
 */
const HOLIDAYS: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-01-19": "Martin Luther King Jr. Day",
  "2026-02-16": "Washington's Birthday",
  "2026-04-03": "Good Friday",
  "2026-05-25": "Memorial Day",
  "2026-06-19": "Juneteenth",
  "2026-07-03": "Independence Day",
  "2026-09-07": "Labor Day",
  "2026-11-26": "Thanksgiving",
  "2026-12-25": "Christmas",
  "2027-01-01": "New Year's Day",
  "2027-01-18": "Martin Luther King Jr. Day",
  "2027-02-15": "Washington's Birthday",
  "2027-03-26": "Good Friday",
  "2027-05-31": "Memorial Day",
  "2027-06-18": "Juneteenth",
  "2027-07-05": "Independence Day",
  "2027-09-06": "Labor Day",
  "2027-11-25": "Thanksgiving",
  "2027-12-24": "Christmas",
  "2028-01-17": "Martin Luther King Jr. Day",
  "2028-02-21": "Washington's Birthday",
  "2028-04-14": "Good Friday",
  "2028-05-29": "Memorial Day",
  "2028-06-19": "Juneteenth",
  "2028-07-04": "Independence Day",
  "2028-09-04": "Labor Day",
  "2028-11-23": "Thanksgiving",
  "2028-12-25": "Christmas",
};

const EARLY_CLOSES = new Set([
  "2026-11-27",
  "2026-12-24",
  "2027-11-26",
  "2028-07-03",
  "2028-11-24",
]);

const PRE_OPEN = 4 * 60;
const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;
const EARLY_CLOSE = 13 * 60;
const AFTER_END = 20 * 60;
const EARLY_AFTER_END = 17 * 60;

export type Session = "closed" | "pre" | "open" | "after";

export interface ClockStatus {
  session: Session;
  /** One line for the top bar, e.g. "Closes in 2h 14m". */
  text: string;
  /** Minutes until the next change of session. */
  minutesLeft: number;
}

const newYork = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The New York date (YYYY-MM-DD) and minutes after midnight of a moment. */
function newYorkNow(ms: number): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    newYork.formatToParts(ms).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

const nextDate = (date: string) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);

/** Whether the market trades on a New York date. */
export function isTradingDay(date: string): boolean {
  const day = weekday(date);
  return day !== 0 && day !== 6 && !(date in HOLIDAYS);
}

/** "45m", "2h 14m", or "1d 12h". */
export function countdown(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  if (whole < 60) return `${whole}m`;
  if (whole < 24 * 60) return `${Math.floor(whole / 60)}h ${whole % 60}m`;
  return `${Math.floor(whole / 1440)}d ${Math.floor((whole % 1440) / 60)}h`;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Where the market is now, and how long until it changes. */
export function marketClock(nowMs: number): ClockStatus {
  const { date, minutes } = newYorkNow(nowMs);
  if (isTradingDay(date)) {
    const early = EARLY_CLOSES.has(date);
    const close = early ? EARLY_CLOSE : CLOSE;
    const afterEnd = early ? EARLY_AFTER_END : AFTER_END;
    if (minutes >= OPEN && minutes < close) {
      const left = close - minutes;
      return {
        session: "open",
        text: `Market open · closes in ${countdown(left)}${early ? " (early close, 1 PM)" : ""}`,
        minutesLeft: left,
      };
    }
    if (minutes >= PRE_OPEN && minutes < OPEN) {
      const left = OPEN - minutes;
      return {
        session: "pre",
        text: `Pre-market · opens in ${countdown(left)}`,
        minutesLeft: left,
      };
    }
    if (minutes >= close && minutes < afterEnd) {
      const left = afterEnd - minutes;
      return {
        session: "after",
        text: `After hours · ends in ${countdown(left)}`,
        minutesLeft: left,
      };
    }
    if (minutes < PRE_OPEN) {
      const left = OPEN - minutes;
      return {
        session: "closed",
        text: `Closed · opens at 9:30 AM (in ${countdown(left)})`,
        minutesLeft: left,
      };
    }
  }
  // Closed for the rest of today: find the next trading day's open.
  let next = nextDate(date);
  let days = 1;
  while (!isTradingDay(next) && days < 14) {
    next = nextDate(next);
    days++;
  }
  const left = days * 1440 + OPEN - minutes;
  const why = HOLIDAYS[date]
    ? `Closed for ${HOLIDAYS[date]}`
    : weekday(date) === 0 || weekday(date) === 6
      ? "Closed for the weekend"
      : "Closed";
  const when = days === 1 ? "tomorrow" : DAY_NAMES[weekday(next)];
  return {
    session: "closed",
    text: `${why} · opens ${when} 9:30 AM (in ${countdown(left)})`,
    minutesLeft: left,
  };
}
