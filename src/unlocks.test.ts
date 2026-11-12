import { describe, expect, it } from "vitest";
import { newAccount, placeMarketOrder } from "./portfolio";
import { isLocked, levelProgress } from "./unlocks";

/** An account after `rounds` buy-and-sell round trips of SPY, the first `withStop` with a stop. */
function accountAfter(rounds: number, withStop = 0) {
  let account = newAccount();
  let time = 1;
  for (let round = 0; round < rounds; round++) {
    account = placeMarketOrder(
      account,
      {
        symbol: "SPY",
        side: "buy",
        quantity: 1,
        ...(round < withStop ? { stopLoss: 90 } : {}),
      },
      100,
      time++,
    );
    account = placeMarketOrder(
      account,
      { symbol: "SPY", side: "sell", quantity: 1 },
      101,
      time++,
    );
  }
  return account;
}

describe("Beginner levels", () => {
  it("starts a new account at level 1, needing one buy and sell", () => {
    expect(levelProgress(newAccount())).toMatchObject({
      level: 1,
      next: { level: { name: "Chart tools" }, done: 0, needed: 1 },
    });
  });

  it("does not count a buy that hasn't been sold", () => {
    const account = placeMarketOrder(
      newAccount(),
      { symbol: "SPY", side: "buy", quantity: 1 },
      100,
      1,
    );
    expect(levelProgress(account).level).toBe(1);
  });

  it("reaches level 2 after one round trip, then counts trades with a stop", () => {
    expect(levelProgress(accountAfter(1, 1))).toMatchObject({
      level: 2,
      next: { level: { name: "Trader" }, done: 1, needed: 3 },
    });
  });

  it("needs stops for level 3: closed trades alone don't do it", () => {
    expect(levelProgress(accountAfter(6, 0)).level).toBe(2);
    expect(levelProgress(accountAfter(3, 3)).level).toBe(3);
  });

  it("reaches level 4 after 5 closed trades, with nothing left", () => {
    expect(levelProgress(accountAfter(5, 3))).toEqual({ level: 4, next: null });
  });

  it("ignores option trades", () => {
    const contract = {
      contractSymbol: "SPY261218C00700000",
      type: "call" as const,
      strike: 700,
      expiration: Date.UTC(2026, 11, 18) / 1000,
    };
    const account = {
      ...newAccount(),
      trades: [
        {
          id: "2",
          time: 2,
          symbol: "SPY",
          side: "sell" as const,
          quantity: 1,
          price: 6,
          contract,
          realizedPnl: 100,
        },
        {
          id: "1",
          time: 1,
          symbol: "SPY",
          side: "buy" as const,
          quantity: 1,
          price: 5,
          contract,
        },
      ],
    };
    expect(levelProgress(account).level).toBe(1);
  });

  it("hides nothing in Advanced and Advanced-only things always in Beginner", () => {
    expect(isLocked("advanced", "advanced", 1)).toBe(false);
    expect(isLocked(4, "advanced", 1)).toBe(false);
    expect(isLocked("advanced", "beginner", 4)).toBe(true);
    expect(isLocked(3, "beginner", 2)).toBe(true);
    expect(isLocked(3, "beginner", 3)).toBe(false);
  });
});
