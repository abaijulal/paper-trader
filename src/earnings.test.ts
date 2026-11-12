import { describe, expect, it } from "vitest";
import { daysUntil, earningsWarning, whenText } from "./earnings";
import type { EarningsDate } from "./marketApi";

const seconds = (iso: string) => Date.parse(iso) / 1000;
// Thursday Nov 12 2026, 1 PM in New York.
const now = Date.parse("2026-11-12T18:00:00Z");

const nvda: EarningsDate = {
  symbol: "NVDA",
  time: seconds("2026-11-17T21:00:00Z"),
  timing: "after-close",
  estimated: false,
};

describe("earnings labels", () => {
  it("counts New York calendar days, not hours", () => {
    expect(daysUntil(nvda, now)).toBe(5);
    // 11:30 PM in New York on the 12th is still today there, though it's the 13th in UTC.
    expect(
      daysUntil({ ...nvda, time: seconds("2026-11-13T04:30:00Z") }, now),
    ).toBe(0);
  });

  it("says the day and when in it, or that it's estimated", () => {
    expect(whenText(nvda)).toBe("Tue, Nov 17 · after the close");
    expect(
      whenText({
        symbol: "AAPL",
        time: seconds("2027-01-28T21:00:00Z"),
        timing: "unknown",
        estimated: true,
      }),
    ).toBe("Thu, Jan 28 (estimated)");
  });

  it("warns on the ticket only within a week", () => {
    expect(earningsWarning(nvda, now)).toBe(
      "NVDA reports earnings in 5 days (Tue, Nov 17 · after the close). Prices can jump 5–10% overnight on earnings, and a stop can't protect you from a gap.",
    );
    expect(
      earningsWarning({ ...nvda, time: seconds("2026-11-25T21:00:00Z") }, now),
    ).toBeNull();
    expect(earningsWarning(null, now)).toBeNull();
  });
});
