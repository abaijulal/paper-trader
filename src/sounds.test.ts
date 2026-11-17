import { describe, expect, it } from "vitest";
import { newAccount, placeMarketOrder } from "./portfolio";
import {
  setSoundEnabled,
  soundEnabled,
  soundForTrades,
  SOUNDS,
} from "./sounds";

const bought = placeMarketOrder(
  newAccount(),
  { symbol: "AAPL", side: "buy", quantity: 10 },
  100,
  1,
);
const soldAt = (price: number) =>
  placeMarketOrder(
    bought,
    { symbol: "AAPL", side: "sell", quantity: 10 },
    price,
    2,
  ).trades;

describe("trade sounds", () => {
  it("clicks when an order opens a position", () => {
    expect(soundForTrades([], bought.trades)).toBe("fill");
  });

  it("chimes for a winning close and drops for a losing one", () => {
    expect(soundForTrades(bought.trades, soldAt(105))).toBe("win");
    expect(soundForTrades(bought.trades, soldAt(95))).toBe("loss");
  });

  it("just clicks for a close at breakeven", () => {
    expect(soundForTrades(bought.trades, soldAt(100))).toBe("fill");
  });

  it("stays quiet when no trade was added", () => {
    expect(soundForTrades(bought.trades, bought.trades)).toBeNull();
    // A note added to a trade makes a new list of the same length.
    expect(soundForTrades(bought.trades, [...bought.trades])).toBeNull();
    // Resetting the account empties the list.
    expect(soundForTrades(bought.trades, [])).toBeNull();
  });

  it("is on until switched off, and remembers", () => {
    const items = new Map<string, string>();
    const storage = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    };
    expect(soundEnabled(storage)).toBe(true);
    setSoundEnabled(storage, false);
    expect(soundEnabled(storage)).toBe(false);
    setSoundEnabled(storage, true);
    expect(soundEnabled(storage)).toBe(true);
  });

  it("keeps every sound short and quiet", () => {
    for (const notes of Object.values(SOUNDS)) {
      const end = Math.max(...notes.map((note) => note.start + note.length));
      expect(end).toBeLessThanOrEqual(0.5);
      expect(Math.max(...notes.map((note) => note.volume))).toBeLessThan(0.1);
    }
  });
});
