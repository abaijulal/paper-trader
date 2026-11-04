import { describe, expect, it } from "vitest";
import { autoChecklist, CHECKLIST, MOODS } from "./orders";
import { newAccount, placeMarketOrder } from "./portfolio";
import { closedTrades, tradeStats } from "./tradeStats";

/** Buys 10 SPY with a mood and checklist, then sells at `exit`. */
function roundTrip(
  account: ReturnType<typeof newAccount>,
  time: number,
  exit: number,
  mood: string | undefined,
  checklist: string[] | undefined,
) {
  const bought = placeMarketOrder(
    account,
    { symbol: "SPY", side: "buy", quantity: 10, mood, checklist },
    100,
    time,
  );
  return placeMarketOrder(
    bought,
    { symbol: "SPY", side: "sell", quantity: 10, mood: "Calm" },
    exit,
    time + 60_000,
  );
}

describe("mood tags and the pre-trade checklist", () => {
  it("offers six moods and four checklist items", () => {
    expect(MOODS).toContain("FOMO");
    expect(CHECKLIST.map((item) => item.id)).toEqual([
      "trend",
      "stop",
      "reward",
      "calm",
    ]);
  });

  it("saves the mood and checklist on the opening trade only", () => {
    const account = roundTrip(newAccount(), 0, 105, "FOMO", ["stop", "calm"]);
    const [sell, buy] = account.trades;
    expect(buy).toMatchObject({ mood: "FOMO", checklist: ["stop", "calm"] });
    // Closing a position isn't a new decision, so it carries no mood.
    expect(sell.mood).toBeUndefined();
    const [closed] = closedTrades(account.trades);
    expect(closed).toMatchObject({ mood: "FOMO", checklistScore: 2 });
  });

  it("groups results by mood and by checklist score in Analysis", () => {
    let account = newAccount();
    account = roundTrip(account, 0, 110, "Calm", [
      "trend",
      "stop",
      "reward",
      "calm",
    ]);
    account = roundTrip(account, 1e6, 95, "FOMO", []);
    account = roundTrip(account, 2e6, 97, undefined, undefined);
    const stats = tradeStats(closedTrades(account.trades));
    const mood = Object.fromEntries(
      stats.byMood.map((group) => [group.name, group.pnl]),
    );
    expect(mood).toEqual({ Calm: 100, FOMO: -50, "No mood tagged": -30 });
    expect(stats.byChecklist.map((group) => group.name).sort()).toEqual([
      "0 of 4 ticked",
      "All 4 ticked",
      "No checklist",
    ]);
  });

  it("ticks stop and reward by itself from the ticket's prices", () => {
    // Buy at 100: stop 95 risks 5, target 110 makes 10, so reward is 2×.
    expect(autoChecklist(100, 95, 110)).toEqual({ stop: true, reward: true });
    expect(autoChecklist(100, 95, 105)).toEqual({ stop: true, reward: false });
    expect(autoChecklist(100, undefined, 110)).toEqual({
      stop: false,
      reward: false,
    });
    // A short: stop above, target below.
    expect(autoChecklist(100, 105, 90)).toEqual({ stop: true, reward: true });
  });
});
