import { describe, expect, it } from "vitest";
import { filterTrades, type Trade } from "./portfolio";

const trades: Trade[] = [
  { id: "1", time: 1, symbol: "AAPL", side: "buy", quantity: 10, price: 200 },
  { id: "2", time: 2, symbol: "TSLA", side: "buy", quantity: 2, price: 400 },
  {
    id: "3",
    time: 3,
    symbol: "AAPL",
    side: "sell",
    quantity: 5,
    price: 210,
    realizedPnl: 50,
  },
];

describe("trade log filters", () => {
  it("shows one symbol's trades", () => {
    expect(
      filterTrades(trades, { symbol: "AAPL", side: "all" }).map((t) => t.id),
    ).toEqual(["1", "3"]);
  });

  it("shows only sells", () => {
    expect(
      filterTrades(trades, { symbol: "all", side: "sell" }).map((t) => t.id),
    ).toEqual(["3"]);
  });
});
