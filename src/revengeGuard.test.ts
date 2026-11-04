import { describe, expect, it } from "vitest";
import type { Trade } from "./portfolio";
import { afterLossResults, revengeWarnings } from "./revengeGuard";
import { closedTrades } from "./tradeStats";

const MINUTE = 60_000;
let nextId = 0;

/** A stock trade at `minute`; pass `pnl` for a sell that closes a position. */
function trade(
  minute: number,
  side: "buy" | "sell",
  price: number,
  extra: Partial<Trade> = {},
): Trade {
  return {
    id: String(nextId++),
    time: minute * MINUTE,
    symbol: "SPY",
    side,
    quantity: 10,
    price,
    ...extra,
  };
}

/** Given oldest first, stored newest first like the app. */
const history = (...oldestFirst: Trade[]) => [...oldestFirst].reverse();

/** A buy and sell of 10 SPY that makes `pnl`, closing at `minute`. */
const roundTrip = (minute: number, pnl: number) => [
  trade(minute - 1, "buy", 500),
  trade(minute, "sell", 500 + pnl / 10, { realizedPnl: pnl }),
];

describe("revenge-trade guard", () => {
  it("stays quiet with no history or after a win", () => {
    expect(revengeWarnings([], 5000, 0)).toEqual([]);
    expect(
      revengeWarnings(history(...roundTrip(10, 50)), 5000, 12 * MINUTE),
    ).toEqual([]);
  });

  it("warns about a new trade right after a loss", () => {
    const [warning] = revengeWarnings(
      history(...roundTrip(10, -80)),
      5000,
      12 * MINUTE,
    );
    expect(warning).toContain("You closed a $80.00 loss on SPY 2 minutes ago");
  });

  it("lets it go once some time has passed", () => {
    expect(
      revengeWarnings(history(...roundTrip(10, -80)), 5000, 30 * MINUTE),
    ).toEqual([]);
  });

  it("notices three losses in a row", () => {
    const trades = history(
      ...roundTrip(10, -10),
      ...roundTrip(20, -10),
      ...roundTrip(30, -10),
    );
    expect(revengeWarnings(trades, 5000, 60 * MINUTE)).toEqual([
      "That's 3 losing trades in a row. Many traders stop for the day after a streak like this.",
    ]);
  });

  it("notices a trade much bigger than usual soon after a loss", () => {
    const trades = history(
      ...roundTrip(10, 20),
      ...roundTrip(20, 20),
      ...roundTrip(30, -20),
    );
    // Usual size: 10 × $500 = $5,000. At minute 40 the loss is 10 minutes old.
    const warnings = revengeWarnings(trades, 15_000, 40 * MINUTE);
    expect(warnings).toEqual([
      "This trade ($15,000.00) is 3.0× your usual size ($5,000.00), soon after a loss.",
    ]);
    expect(revengeWarnings(trades, 6000, 40 * MINUTE)).toEqual([]);
  });
});

describe("results after a loss", () => {
  it("splits trades opened soon after a loss from the rest", () => {
    const closed = closedTrades(
      history(
        ...roundTrip(10, -50), // a loss closed at minute 10
        ...roundTrip(15, -30), // opened at 14: right after it
        ...roundTrip(120, 40), // opened much later
      ),
    );
    const { afterLoss, others } = afterLossResults(closed);
    expect(afterLoss).toEqual({ trades: 1, winRate: 0, averagePnl: -30 });
    expect(others.trades).toBe(2);
    expect(others.winRate).toBe(0.5);
  });
});
