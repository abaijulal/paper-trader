import { describe, expect, it } from "vitest";
import {
  daysBetween,
  ECONOMIC_EVENTS,
  heldSymbols,
  nextEvent,
  scheduleRunningOut,
  upcomingEvents,
} from "./economicCalendar";
import { newAccount, placeMarketOrder, placeOptionOrder } from "./portfolio";

describe("economic calendar", () => {
  it("lists the events in date order, each on a weekday", () => {
    const dates = ECONOMIC_EVENTS.map((event) => event.date);
    expect(dates).toEqual([...dates].sort());
    for (const event of ECONOMIC_EVENTS) {
      const day = new Date(`${event.date}T12:00:00Z`).getUTCDay();
      expect(day, event.date).toBeGreaterThanOrEqual(1);
      expect(day, event.date).toBeLessThanOrEqual(5);
    }
  });

  it("puts jobs reports on Fridays and Fed decisions mid-week", () => {
    const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
    // BLS's 2026 schedule put the January jobs report on Wednesday, Feb 11,
    // and June's on Thursday, July 2 (Friday, July 3 was the July 4 holiday).
    const offFriday = ["2026-02-11", "2026-07-02"];
    for (const event of ECONOMIC_EVENTS) {
      if (event.kind === "jobs" && !offFriday.includes(event.date))
        expect(weekday(event.date), event.date).toBe(5);
      if (event.kind === "fed") expect(weekday(event.date), event.date).toBe(3);
    }
  });

  it("counts whole days between dates, across months", () => {
    expect(daysBetween("2026-11-16", "2026-12-04")).toBe(18);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });

  it("finds what's coming in a window, both ends included", () => {
    expect(
      upcomingEvents("2026-11-16", 21).map((e) => [e.date, e.kind]),
    ).toEqual([["2026-12-04", "jobs"]]);
    // Dec 9 is 23 days after Nov 16.
    expect(
      upcomingEvents("2026-11-16", 23).map((e) => [e.date, e.kind]),
    ).toEqual([
      ["2026-12-04", "jobs"],
      ["2026-12-09", "fed"],
    ]);
    expect(upcomingEvents("2026-12-10", 0).map((e) => e.kind)).toEqual(["cpi"]);
  });

  it("names the next event even when it's further away", () => {
    expect(nextEvent("2026-11-16")?.date).toBe("2026-12-04");
    expect(nextEvent("2028-01-01")).toBeNull();
  });

  it("knows when the schedule needs next year's dates", () => {
    expect(scheduleRunningOut("2026-11-16")).toBe(false);
    expect(scheduleRunningOut("2027-11-20")).toBe(true);
  });

  it("lists the stocks held, counting an option's stock", () => {
    let account = placeMarketOrder(
      newAccount(),
      { symbol: "TSLA", side: "buy", quantity: 1 },
      200,
      1,
    );
    account = placeOptionOrder(
      account,
      {
        underlying: "AAPL",
        contract: {
          contractSymbol: "AAPL261120C00350000",
          type: "call",
          strike: 350,
          expiration: Date.UTC(2026, 10, 20) / 1000,
        },
        side: "buy",
        quantity: 1,
      },
      2,
      2,
    );
    expect(heldSymbols(account)).toEqual(["AAPL", "TSLA"]);
    expect(heldSymbols(newAccount())).toEqual([]);
  });
});
