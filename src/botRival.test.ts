import { describe, expect, it } from "vitest";
import {
  BOT_TRADE_SIZE,
  botTradesForDay,
  BOTS,
  outcomeOf,
  recordDay,
  sessions,
  weekTally,
} from "./botRival";
import type { Candle } from "./marketApi";

/** Two days of 5-minute candles: flat on Monday, then Tuesday's closes. */
function twoDays(tuesday: number[]): Candle[] {
  const day = (date: string, closes: number[]) =>
    closes.map((close, i) => ({
      time: Date.parse(`${date}T09:30:00Z`) / 1000 + i * 300,
      open: close,
      high: close + 0.05,
      low: close - 0.05,
      close,
      volume: 1000,
    }));
  const monday = Array.from({ length: 78 }, (_, i) => 100 + (i % 2) * 0.1);
  return [...day("2026-11-02", monday), ...day("2026-11-03", tuesday)];
}

/** A dip that pushes RSI under 30, stops falling, then rallies 3%. */
const bounce = twoDays([
  ...Array.from({ length: 6 }, (_, i) => 100 - i * 0.25),
  ...Array.from({ length: 12 }, (_, i) => 98.75 + i * 0.3),
]);
/** A drop that keeps going. */
const slide = twoDays(Array.from({ length: 30 }, (_, i) => 100 - i * 0.2));

const dip = BOTS.find((bot) => bot.id === "dip")!;

describe("beat the bot", () => {
  it("finds the trading days in the candles", () => {
    expect(sessions(bounce)).toEqual(["2026-11-02", "2026-11-03"]);
  });

  it("has the dip buyer take profit when a dip bounces", () => {
    const [trade] = botTradesForDay("TEST", bounce, dip, "2026-11-03");
    expect(trade.reason).toBe("target");
    // $10,000 a trade, so a 1% target makes $100.
    expect(trade.pnl).toBeCloseTo(BOT_TRADE_SIZE * 0.01, 5);
  });

  it("has the dip buyer stop out when the drop keeps going", () => {
    const [trade] = botTradesForDay("TEST", slide, dip, "2026-11-03");
    expect(trade.reason).toBe("stop");
    expect(trade.pnl).toBeLessThan(0);
  });

  it("only counts trades that start on the chosen day", () => {
    for (const trade of botTradesForDay("TEST", bounce, dip, "2026-11-02")) {
      expect(trade.entryTime).toBeLessThan(
        Date.parse("2026-11-03T00:00:00Z") / 1000,
      );
    }
    expect(botTradesForDay("TEST", bounce, dip, "2026-11-04")).toEqual([]);
  });

  it("keeps one score per day and tallies the week", () => {
    let history = recordDay([], {
      date: "2026-11-02",
      botId: "dip",
      you: 50,
      bot: 20,
    });
    history = recordDay(history, {
      date: "2026-11-03",
      botId: "dip",
      you: 10,
      bot: 30,
    });
    // A later look at the same day replaces the earlier score.
    history = recordDay(history, {
      date: "2026-11-03",
      botId: "dip",
      you: 40,
      bot: 30,
    });
    expect(history).toHaveLength(2);
    expect(weekTally(history, "dip", "2026-11-02")).toEqual({
      win: 2,
      loss: 0,
      tie: 0,
    });
    expect(outcomeOf({ date: "", botId: "", you: 5, bot: 5 })).toBe("tie");
  });
});
