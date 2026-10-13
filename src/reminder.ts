function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * A calendar file for a daily "journal about your day" event at the given
 * time ("HH:MM"). Opening it on an iPhone offers to add it to Calendar, which
 * then sends the reminder. Web apps can't send daily notifications without a server.
 */
export function dailyReminderCalendar(time: string, startDate: Date): string {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  const hours = match === null ? 21 : Math.min(23, Number(match[1]));
  const minutes = match === null ? 0 : Math.min(59, Number(match[2]));
  const date = `${startDate.getFullYear()}${pad(startDate.getMonth() + 1)}${pad(startDate.getDate())}`;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Voice Journal//Daily reminder//EN",
    "BEGIN:VEVENT",
    "UID:voice-journal-daily-reminder",
    `DTSTAMP:${stamp}Z`,
    `DTSTART:${date}T${pad(hours)}${pad(minutes)}00`,
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY",
    "SUMMARY:Journal about your day",
    "DESCRIPTION:Open Voice Journal and talk for a minute about how it went.",
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Time to journal",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
