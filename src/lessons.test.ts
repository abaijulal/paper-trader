import { describe, expect, it } from "vitest";
import {
  activitySince,
  CHALLENGES,
  checkProgress,
  LESSONS,
  loadProgress,
  nextLesson,
  type Progress,
  saveProgress,
} from "./lessons";
import { newAccount, type Trade } from "./portfolio";

function memoryStorage() {
  const saved = new Map<string, string>();
  return {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
}

const HOUR = 60 * 60 * 1000;
let nextId = 0;

/** A stock trade; pass `pnl` for a sell that closes a position. */
function trade(
  symbol: string,
  side: "buy" | "sell",
  price: number,
  time: number,
  extra: Partial<Trade> = {},
): Trade {
  return {
    id: String(nextId++),
    time,
    symbol,
    side,
    quantity: 1,
    price,
    ...extra,
  };
}

/** An account whose trades are given oldest first, stored newest first like the app. */
function accountWith(...oldestFirst: Trade[]) {
  return { ...newAccount(), trades: [...oldestFirst].reverse() };
}

const fresh = (): Progress => ({ done: new Set(), since: 0 });
const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe("beginner lessons", () => {
  it("covers what Nitin got stuck on, in beginner order", () => {
    const order = LESSONS.map((lesson) => lesson.id);
    expect(order.indexOf("first-trade")).toBeLessThan(
      order.indexOf("limit-orders"),
    );
    expect(order.indexOf("limit-orders")).toBeLessThan(
      order.indexOf("stops-and-targets"),
    );
  });

  it("starts at lesson 1 and moves on as lessons are done", () => {
    const done = new Set<string>();
    expect(nextLesson(done)).toBe(LESSONS[0]);
    done.add(LESSONS[0].id);
    expect(nextLesson(done)).toBe(LESSONS[1]);
    LESSONS.forEach((lesson) => done.add(lesson.id));
    expect(nextLesson(done)).toBeUndefined();
  });

  it("remembers finished lessons and Start over time after a reload", () => {
    const storage = memoryStorage();
    saveProgress(storage, {
      done: new Set([LESSONS[0].id, CHALLENGES[0].id]),
      since: 123,
    });
    expect(loadProgress(storage)).toEqual({
      done: new Set([LESSONS[0].id, CHALLENGES[0].id]),
      since: 123,
    });
  });

  it("keeps progress saved by the first version", () => {
    const storage = memoryStorage();
    storage.setItem(
      "paper-lessons-done-v1",
      JSON.stringify(["gone", LESSONS[2].id]),
    );
    expect(loadProgress(storage)).toEqual({
      done: new Set([LESSONS[2].id]),
      since: 0,
    });
  });

  it("ignores broken saved progress", () => {
    const storage = memoryStorage();
    storage.setItem("paper-lessons-done-v1", "not json");
    expect(loadProgress(storage)).toEqual({ done: new Set(), since: 0 });
  });
});

describe("checking off lessons and challenges from trades", () => {
  it("does not finish trading lessons just by reading them", () => {
    const progress = fresh();
    expect(checkProgress(progress, activitySince(newAccount(), 0))).toEqual([]);
  });

  it("finishes the first-trade lesson after a buy and a sell", () => {
    const progress = fresh();
    const bought = accountWith(trade("SPY", "buy", 500, 1000));
    expect(ids(checkProgress(progress, activitySince(bought, 0)))).toEqual([]);

    const sold = accountWith(
      trade("SPY", "buy", 500, 1000),
      trade("SPY", "sell", 501, 2000, { realizedPnl: 1 }),
    );
    expect(ids(checkProgress(progress, activitySince(sold, 0)))).toEqual([
      "first-trade",
    ]);
    // Already done: no second notice.
    expect(checkProgress(progress, activitySince(sold, 0))).toEqual([]);
  });

  it("finishes the limit lesson when a limit order is waiting", () => {
    const progress = fresh();
    const account = {
      ...newAccount(),
      orders: [
        {
          id: "o1",
          symbol: "SPY",
          side: "buy" as const,
          quantity: 1,
          limitPrice: 495,
          createdAt: 1000,
        },
      ],
    };
    expect(ids(checkProgress(progress, activitySince(account, 0)))).toEqual([
      "limit-orders",
    ]);
  });

  it("counts trades with a stop toward the stop lesson and challenge", () => {
    const progress = fresh();
    const withStops = accountWith(
      ...[1, 2, 3, 4, 5].map((n) =>
        trade("SPY", "buy", 500, n * 1000, { stopLoss: 490 }),
      ),
    );
    expect(ids(checkProgress(progress, activitySince(withStops, 0)))).toEqual([
      "stops-and-targets",
      "five-stops",
    ]);
  });

  it("finishes target, three-stock, hold-a-day, and three-win challenges", () => {
    const progress = fresh();
    const account = accountWith(
      trade("SPY", "buy", 500, 0),
      trade("SPY", "sell", 510, 25 * HOUR, {
        realizedPnl: 10,
        trigger: "target",
      }),
      trade("AAPL", "buy", 200, 26 * HOUR),
      trade("AAPL", "sell", 201, 27 * HOUR, { realizedPnl: 1 }),
      trade("TSLA", "buy", 300, 28 * HOUR),
      trade("TSLA", "sell", 301, 29 * HOUR, { realizedPnl: 1 }),
    );
    expect(ids(checkProgress(progress, activitySince(account, 0)))).toEqual([
      "first-trade",
      "hit-target",
      "three-stocks",
      "hold-a-day",
      "three-wins",
    ]);
  });

  it("only counts trades made after Start over", () => {
    const progress: Progress = { done: new Set(), since: 5000 };
    const account = accountWith(
      trade("SPY", "buy", 500, 1000),
      trade("SPY", "sell", 501, 2000, { realizedPnl: 1 }),
    );
    expect(checkProgress(progress, activitySince(account, 5000))).toEqual([]);
  });

  it("leaves option trades out", () => {
    const option = {
      contractSymbol: "SPY261120C00500000",
      type: "call" as const,
      strike: 500,
      expiration: 0,
    };
    const account = accountWith(
      trade("SPY", "buy", 5, 1000, { contract: option, stopLoss: 1 }),
    );
    expect(activitySince(account, 0).trades).toEqual([]);
  });
});
