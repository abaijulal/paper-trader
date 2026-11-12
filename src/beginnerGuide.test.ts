import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  adviceFor,
  loadHidden,
  loadMode,
  PAGE_GUIDES,
  saveHidden,
  saveMode,
} from "./beginnerGuide";
import { newAccount, type Trade } from "./portfolio";

function memoryStorage() {
  const saved = new Map<string, string>();
  return {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
}

let nextId = 0;
function trade(
  symbol: string,
  side: "buy" | "sell",
  price: number,
  extra: Partial<Trade> = {},
): Trade {
  return {
    id: String(nextId++),
    time: nextId * 1000,
    symbol,
    side,
    quantity: 1,
    price,
    ...extra,
  };
}

/** Trades given oldest first, stored newest first like the app. */
const accountWith = (...oldestFirst: Trade[]) => ({
  ...newAccount(),
  trades: [...oldestFirst].reverse(),
});

describe("Beginner mode", () => {
  it("starts in Advanced, so the app looks as it always has", () => {
    expect(loadMode(memoryStorage())).toBe("advanced");
  });

  it("remembers the mode and hidden cards after a reload", () => {
    const storage = memoryStorage();
    saveMode(storage, "beginner");
    saveHidden(storage, new Set(["trade", "not-a-page"]));
    expect(loadMode(storage)).toBe("beginner");
    expect(loadHidden(storage)).toEqual(new Set(["trade"]));
  });

  it("has a guide for every page in the app except Start here", () => {
    const html = readFileSync(
      new URL("../index.html", import.meta.url),
      "utf8",
    );
    const pages = [...html.matchAll(/data-page="([a-z]+)"/g)].map((m) => m[1]);
    for (const page of pages.filter((name) => name !== "learn")) {
      expect(PAGE_GUIDES[page], page).toBeDefined();
    }
  });
});

describe("advice from your own trades", () => {
  it("suggests a first small trade when there are none", () => {
    expect(adviceFor("trade", newAccount())[0]).toContain("1 share of SPY");
    expect(adviceFor("sentiment", newAccount())).toEqual([]);
  });

  it("notices recent trades without a stop loss", () => {
    const account = accountWith(
      trade("SPY", "buy", 500),
      trade("AAPL", "buy", 200),
      trade("TSLA", "buy", 300),
    );
    expect(adviceFor("trade", account)[0]).toBe(
      "Your last 3 trades had no stop loss. Set one before you buy so a bad trade can't cost too much.",
    );
  });

  it("says nothing about stops once the trader uses them", () => {
    const account = accountWith(
      trade("SPY", "buy", 500),
      trade("AAPL", "buy", 200, { stopLoss: 190 }),
    );
    expect(adviceFor("trade", account).join(" ")).not.toContain("stop loss");
  });

  it("suggests a second stock after several trades of one", () => {
    const account = accountWith(
      trade("SPY", "buy", 500, { stopLoss: 490 }),
      trade("SPY", "sell", 501, { realizedPnl: 1 }),
      trade("SPY", "buy", 500, { stopLoss: 490 }),
    );
    expect(adviceFor("home", account)).toContain(
      "You've only traded SPY. Try a second stock to see how differently it moves.",
    );
  });

  it("warns when most of the account is in one stock", () => {
    const account = {
      ...accountWith(trade("NVDA", "buy", 100, { stopLoss: 90 })),
      cash: 30_000,
      positions: {
        NVDA: { symbol: "NVDA", quantity: 700, averageCost: 100 },
      },
    };
    expect(adviceFor("home", account).join(" ")).toContain(
      "About 70% of your account is in NVDA",
    );
  });

  it("compares average loss and win on Analysis", () => {
    const account = accountWith(
      trade("SPY", "buy", 500, { stopLoss: 400 }),
      trade("SPY", "sell", 501, { realizedPnl: 1 }),
      trade("AAPL", "buy", 200, { stopLoss: 100 }),
      trade("AAPL", "sell", 190, { realizedPnl: -10 }),
      trade("TSLA", "buy", 300, { stopLoss: 200 }),
      trade("TSLA", "sell", 302, { realizedPnl: 2 }),
    );
    expect(adviceFor("analysis", account)).toEqual([
      "Your average loss ($10.00) is bigger than your average win ($1.50). A closer stop or letting winners reach your target can even that out.",
      "With only 3 closed trades, these numbers can swing a lot. Keep trading before reading too much into them.",
    ]);
  });

  it("counts closed option trades like the Analysis stats do", () => {
    const contract = {
      contractSymbol: "TSLA261120C00400000",
      type: "call" as const,
      strike: 400,
      expiration: Date.UTC(2026, 10, 20) / 1000,
    };
    const account = accountWith(
      trade("SPY", "buy", 500, { stopLoss: 490 }),
      trade("SPY", "sell", 505, { realizedPnl: 5 }),
      trade("TSLA", "buy", 4, { contract }),
      trade("TSLA", "sell", 5, { contract, realizedPnl: 100 }),
    );
    expect(adviceFor("analysis", account).join(" ")).toContain(
      "With only 2 closed trades",
    );
  });
});
