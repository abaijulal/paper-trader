import { describe, expect, it } from "vitest";
import {
  candleDate,
  chartClues,
  clueSummary,
  marketBackground,
} from "./guessReview";
import type { Candle } from "./marketApi";

const DAY = 86_400;
const START = Date.UTC(2023, 0, 2) / 1000;

function daily(closes: number[]): Candle[] {
  return closes.map((close, index) => ({
    time: START + index * DAY,
    open: close,
    high: close + 0.5,
    low: close - 0.5,
    close,
    volume: 1000,
  }));
}

// A steady climb: 80 days up a dollar a day.
const rising = daily(Array.from({ length: 80 }, (_, i) => 100 + i));

describe("after-guess breakdown", () => {
  it("names the trend and marks whether it was right", () => {
    const [trend] = chartClues("TEST", rising, 70, 0.02);
    expect(trend).toEqual({
      text: "Uptrend: price was above its 20- and 50-day averages.",
      lean: "up",
      agreed: true,
    });
    expect(chartClues("TEST", rising, 70, -0.02)[0].agreed).toBe(false);
  });

  it("sums the clues up in a sentence", () => {
    const up = { text: "", lean: "up" as const, agreed: true };
    const down = { text: "", lean: "down" as const, agreed: false };
    expect(clueSummary([up, up, down], 0.03)).toBe(
      "2 clues pointed up and 1 down, so the chart leaned up, and it went up. The clues were right this time.",
    );
    expect(clueSummary([], -0.01)).toContain("close to a coin flip");
    expect(clueSummary([up, down], 0.01)).toContain("toss-up");
  });

  it("gives the market's move and the fear gauge for that week", () => {
    const spy = daily([400, 401, 402, 403, 404, 420]);
    const vix = daily([30, 31, 29, 28, 27, 26]);
    const lines = marketBackground(candleDate(spy[0]), false, spy, vix);
    expect(lines).toEqual([
      "The whole market (SPY) moved +5.0% over the same 5 days, a strong week that lifted most stocks.",
      "The VIX fear gauge was 30 that day, so traders were fearful. Big swings either way are more likely when fear is high.",
    ]);
    // When the mystery stock is SPY, the market line would just repeat the answer.
    expect(marketBackground(candleDate(spy[0]), true, spy, vix)).toHaveLength(
      1,
    );
    expect(marketBackground("1999-01-01", false, spy, null)).toEqual([]);
  });
});
