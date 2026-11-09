import { describe, expect, it } from "vitest";
import {
  BADGES,
  type BadgeFacts,
  EMPTY_FACTS,
  loadEarned,
  loadExtraFacts,
  newBadges,
  recordTimeRun,
  recordWhatIf,
} from "./badges";
import type { Trade } from "./portfolio";

let nextId = 0;
/** A stock trade at noon New York time on a November 2026 day. */
function trade(
  day: number,
  side: "buy" | "sell",
  extra: Partial<Trade> = {},
): Trade {
  return {
    id: String(nextId++),
    time: Date.UTC(2026, 10, day, 17, nextId),
    symbol: "SPY",
    side,
    quantity: 1,
    price: 100,
    ...extra,
  };
}

/** Facts with trades given oldest first (stored newest first like the app). */
const facts = (extra: Partial<BadgeFacts>, ...oldestFirst: Trade[]) => ({
  ...EMPTY_FACTS,
  ...extra,
  trades: [...oldestFirst].reverse(),
});
const ids = (f: BadgeFacts, earned: string[] = []) =>
  newBadges(f, new Set(earned)).map((badge) => badge.id);

function memoryStorage() {
  const saved = new Map<string, string>();
  return {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
}

describe("badges", () => {
  it("has 15 badges with unique ids and a how-to line", () => {
    expect(BADGES).toHaveLength(15);
    expect(new Set(BADGES.map((badge) => badge.id)).size).toBe(15);
    for (const badge of BADGES) expect(badge.how.length).toBeGreaterThan(5);
  });

  it("earns nothing with nothing done", () => {
    expect(ids(EMPTY_FACTS)).toEqual([]);
  });

  it("earns trading badges from trades", () => {
    const earned = ids(
      facts(
        {},
        trade(2, "buy", { stopLoss: 95, takeProfit: 105 }),
        trade(2, "sell", { realizedPnl: 5, trigger: "target" }),
        trade(3, "sell"), // a short: selling with nothing to close
      ),
    );
    expect(earned).toEqual(
      expect.arrayContaining([
        "first-trade",
        "first-stop",
        "target-hit",
        "first-short",
      ]),
    );
    expect(earned).not.toContain("ten-trades");
  });

  it("needs 5 stops in a row, not 5 in total", () => {
    const withStop = (day: number) => trade(day, "buy", { stopLoss: 90 });
    const broken = facts(
      {},
      withStop(2),
      withStop(2),
      trade(3, "buy"),
      withStop(3),
      withStop(4),
      withStop(4),
    );
    expect(ids(broken)).not.toContain("stop-streak");
    const streak = facts({}, ...[2, 2, 3, 3, 4].map(withStop));
    expect(ids(streak)).toContain("stop-streak");
  });

  it("earns practice and explorer badges from what the games save", () => {
    const earned = ids(
      facts({
        daily: ["2026-11-03", "2026-11-04", "2026-11-05"].map((date) => ({
          date,
          guess: "up" as const,
          correct: true,
        })),
        endless: { played: 12, correct: 10, streak: 0, bestStreak: 4 },
        hardPatterns: { played: 1, correct: 1, streak: 1, bestStreak: 1 },
        botMatches: [{ date: "2026-11-03", botId: "dip", you: 50, bot: 10 }],
        timeRuns: [{ scenarioId: "bear-2022", edge: 0.02 }],
        usedWhatIf: true,
      }),
    );
    expect(earned).toEqual([
      "daily-streak",
      "endless-ten",
      "hard-pattern",
      "beat-bot",
      "time-traveler",
      "beat-history",
      "what-if",
    ]);
  });

  it("doesn't award a badge twice", () => {
    const f = facts({}, trade(2, "buy"));
    expect(ids(f)).toEqual(["first-trade"]);
    expect(ids(f, ["first-trade"])).toEqual([]);
  });

  it("remembers finished Time machine runs and What if use", () => {
    const storage = memoryStorage();
    expect(loadExtraFacts(storage)).toEqual({
      timeRuns: [],
      usedWhatIf: false,
    });
    recordTimeRun(storage, "nvda-2023", -0.1);
    recordWhatIf(storage);
    expect(loadExtraFacts(storage)).toEqual({
      timeRuns: [{ scenarioId: "nvda-2023", edge: -0.1 }],
      usedWhatIf: true,
    });
    expect(loadEarned({ getItem: () => '["first-trade","gone"]' })).toEqual(
      new Set(["first-trade"]),
    );
  });
});
