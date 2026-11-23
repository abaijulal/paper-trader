import { describe, expect, it } from "vitest";
import { countdown, isTradingDay, marketClock } from "./marketClock";

/** A New York wall time in November 2026 (Eastern Standard Time, UTC−5). */
const ny = (day: number, hour: number, minute = 0) =>
  Date.UTC(2026, 10, day, hour + 5, minute);

describe("market clock", () => {
  it("writes countdowns in minutes, hours, or days", () => {
    expect(countdown(45)).toBe("45m");
    expect(countdown(134)).toBe("2h 14m");
    expect(countdown(2160)).toBe("1d 12h");
  });

  it("knows weekends and holidays", () => {
    expect(isTradingDay("2026-11-20")).toBe(true);
    expect(isTradingDay("2026-11-22")).toBe(false);
    expect(isTradingDay("2026-11-26")).toBe(false);
  });

  it("counts down to the close during regular hours", () => {
    expect(marketClock(ny(18, 13, 46))).toEqual({
      session: "open",
      text: "Market open · closes in 2h 14m",
      minutesLeft: 134,
    });
  });

  it("shows pre-market and after hours", () => {
    expect(marketClock(ny(18, 8, 0)).text).toBe("Pre-market · opens in 1h 30m");
    expect(marketClock(ny(18, 17, 0)).text).toBe("After hours · ends in 3h 0m");
  });

  it("points to tomorrow's open overnight", () => {
    expect(marketClock(ny(18, 21, 0)).text).toBe(
      "Closed · opens tomorrow 9:30 AM (in 12h 30m)",
    );
    expect(marketClock(ny(19, 2, 0)).text).toBe(
      "Closed · opens at 9:30 AM (in 7h 30m)",
    );
  });

  it("skips the weekend to Monday", () => {
    // From Saturday, Monday is named; from Sunday, it's tomorrow.
    expect(marketClock(ny(21, 12, 0)).text).toBe(
      "Closed for the weekend · opens Mon 9:30 AM (in 1d 21h)",
    );
    expect(marketClock(ny(22, 12, 0)).text).toBe(
      "Closed for the weekend · opens tomorrow 9:30 AM (in 21h 30m)",
    );
  });

  it("skips Thanksgiving and knows the early close after it", () => {
    expect(marketClock(ny(26, 10, 0)).text).toBe(
      "Closed for Thanksgiving · opens tomorrow 9:30 AM (in 23h 30m)",
    );
    expect(marketClock(ny(27, 12, 0)).text).toBe(
      "Market open · closes in 1h 0m (early close, 1 PM)",
    );
    expect(marketClock(ny(27, 14, 0)).text).toBe("After hours · ends in 3h 0m");
  });
});
