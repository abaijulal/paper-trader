import { describe, expect, it } from "vitest";
import type { Trade } from "./portfolio";
import {
  closedTrades,
  formatDuration,
  sessionOf,
  stopShareText,
  tradeStats,
} from "./tradeStats";

// Monday Oct 26 2026 in New York (UTC−4).
const at = (hour: number, minute = 0) =>
  Date.UTC(2026, 9, 26, hour + 4, minute);

let nextId = 0;
function trade(
  side: Trade["side"],
  symbol: string,
  quantity: number,
  price: number,
  time: number,
  realizedPnl?: number,
): Trade {
  return {
    id: String(nextId++),
    side,
    symbol,
    quantity,
    price,
    time,
    ...(realizedPnl === undefined ? {} : { realizedPnl }),
  };
}

// Newest first, as the account stores them.
const history: Trade[] = [
  trade("sell", "TSLA", 5, 390, at(14, 30), -50),
  trade("buy", "TSLA", 5, 400, at(13, 0)),
  trade("sell", "AAPL", 5, 210, at(10, 30), 50),
  trade("sell", "AAPL", 5, 205, at(10, 0), 25),
  trade("buy", "AAPL", 10, 200, at(9, 45)),
];

describe("closed trades", () => {
  it("matches each sell with the buys it closed", () => {
    const closed = closedTrades(history);
    expect(closed.map((t) => [t.symbol, t.quantity, t.pnl])).toEqual([
      ["AAPL", 5, 25],
      ["AAPL", 5, 50],
      ["TSLA", 5, -50],
    ]);
    expect(closed[1].holdMinutes).toBe(45);
    expect(closed[2].returnFraction).toBeCloseTo(-0.025);
  });

  it("ignores buys that are still open", () => {
    expect(closedTrades([trade("buy", "NVDA", 1, 100, at(10))])).toEqual([]);
  });

  it("counts option contracts at 100 shares each", () => {
    const contract = {
      contractSymbol: "AAPL261030C00350000",
      type: "call" as const,
      strike: 350,
      expiration: Date.UTC(2026, 9, 30) / 1000,
    };
    const [closed] = closedTrades([
      { ...trade("sell", "AAPL", 1, 3, at(11)), contract },
      { ...trade("buy", "AAPL", 1, 2, at(10)), contract },
    ]);
    expect(closed).toMatchObject({
      kind: "call",
      pnl: 100,
      returnFraction: 0.5,
    });
  });
});

describe("trade stats", () => {
  const stats = tradeStats(closedTrades(history));

  it("finds win rate, average win and loss, and profit factor", () => {
    expect(stats.winRate).toBeCloseTo(2 / 3);
    expect(stats.averageWin).toBe(37.5);
    expect(stats.averageLoss).toBe(-50);
    expect(stats.profitFactor).toBe(1.5);
    expect(stats.totalPnl).toBe(25);
  });

  it("compares how long winners and losers were held", () => {
    expect(stats.averageHoldWinMinutes).toBe(30);
    expect(stats.averageHoldLossMinutes).toBe(90);
    expect(stats.dayTradeShare).toBe(1);
  });

  it("groups by symbol and by time of day, best first", () => {
    expect(stats.bySymbol.map((g) => [g.name, g.pnl])).toEqual([
      ["AAPL", 75],
      ["TSLA", -50],
    ]);
    expect(stats.byTimeOfDay.map((g) => g.name)).toEqual([
      "Open (9:30–11)",
      "Midday (11–2)",
    ]);
  });

  it("has no rates before any trade closes", () => {
    const empty = tradeStats([]);
    expect(empty.winRate).toBeNull();
    expect(empty.profitFactor).toBeNull();
  });
});

describe("helpers", () => {
  it("names the part of the trading day in New York time", () => {
    expect(sessionOf(at(9, 29))).toBe("Pre-market");
    expect(sessionOf(at(12))).toBe("Midday (11–2)");
    expect(sessionOf(at(16, 1))).toBe("After hours");
  });

  it("formats hold times", () => {
    expect(formatDuration(0.5)).toBe("30s");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(240)).toBe("4.0 hr");
  });
});

describe("setups and exit plans", () => {
  const tagged: Trade[] = [
    {
      ...trade("sell", "NVDA", 5, 95, at(15), -25),
      stopLoss: 95,
      trigger: "stop",
    },
    {
      ...trade("buy", "NVDA", 5, 100, at(14)),
      setup: "Breakout",
      stopLoss: 95,
    },
    { ...trade("sell", "AAPL", 5, 110, at(12), 50), trigger: "target" },
    {
      ...trade("buy", "AAPL", 5, 100, at(11)),
      setup: "Breakout",
      reason: "New high on volume",
    },
    trade("sell", "TSLA", 5, 80, at(11), -100),
    { ...trade("buy", "TSLA", 5, 100, at(10)), setup: "RSI oversold bounce" },
  ];
  const closed = closedTrades(tagged);
  const stats = tradeStats(closed);

  it("carries each buy's setup and reason to the trade it closed", () => {
    expect(closed.find((t) => t.symbol === "AAPL")).toMatchObject({
      setup: "Breakout",
      entryReason: "New high on volume",
      exit: "target",
      hadStop: false,
    });
  });

  it("compares setups", () => {
    expect(stats.bySetup.map((g) => [g.name, g.trades, g.pnl])).toEqual([
      ["Breakout", 2, 25],
      ["RSI oversold bounce", 1, -100],
    ]);
  });

  it("counts how trades ended and whether stops were used", () => {
    expect(stats.exits).toMatchObject({ stop: 1, target: 1, "by hand": 1 });
    expect(stats.stopShare).toBeCloseTo(1 / 3);
    expect(stats.averageLossWithStop).toBe(-25);
    expect(stats.averageLossWithoutStop).toBe(-100);
  });
});

describe("short trades", () => {
  it("pairs a short sale with the buy that covered it", () => {
    const [closed] = closedTrades([
      trade("buy", "TSLA", 5, 380, at(13), 100),
      { ...trade("sell", "TSLA", 5, 400, at(10)), setup: "Breakout" },
    ]);
    expect(closed).toMatchObject({
      kind: "short",
      entryPrice: 400,
      exitPrice: 380,
      pnl: 100,
      setup: "Breakout",
      holdMinutes: 180,
    });
    expect(tradeStats([closed]).byKind[0].name).toBe("Shorts");
  });
});

describe("stop share label", () => {
  it("names which trades it counts, leaving out options", () => {
    const contract = {
      contractSymbol: "AAPL261030C00350000",
      type: "call" as const,
      strike: 350,
      expiration: Date.UTC(2026, 9, 30) / 1000,
    };
    const closed = closedTrades([
      { ...trade("sell", "AAPL", 1, 3, at(13)), contract },
      { ...trade("buy", "AAPL", 1, 2, at(12)), contract },
      trade("sell", "SPY", 1, 505, at(11)),
      trade("buy", "SPY", 1, 500, at(10)),
      { ...trade("sell", "NVDA", 1, 105, at(10, 30)), stopLoss: 95 },
      trade("buy", "NVDA", 1, 100, at(9, 45)),
    ]);
    expect(closed).toHaveLength(3);
    expect(stopShareText(closed)).toBe("50% (1 of 2)");
  });

  it("shows a dash with no stock trades", () => {
    expect(stopShareText([])).toBe("—");
  });
});
