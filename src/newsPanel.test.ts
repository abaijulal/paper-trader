import { describe, expect, it } from "vitest";
import { headlineAge } from "./newsPanel";

describe("headline ages", () => {
  const now = Date.UTC(2026, 10, 16, 15, 0);
  const secondsAgo = (seconds: number) => now / 1000 - seconds;

  it("never says 0 minutes", () => {
    expect(headlineAge(secondsAgo(5), now)).toBe("1 min ago");
  });

  it("counts minutes, then hours, then days", () => {
    expect(headlineAge(secondsAgo(45 * 60), now)).toBe("45 min ago");
    expect(headlineAge(secondsAgo(3 * 3600), now)).toBe("3 hr ago");
    expect(headlineAge(secondsAgo(2 * 86_400), now)).toBe("2 d ago");
  });
});
