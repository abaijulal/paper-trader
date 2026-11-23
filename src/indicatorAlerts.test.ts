import { describe, expect, it } from "vitest";
import {
  checkIndicatorAlerts,
  conditionMet,
  describeIndicatorAlert,
  type IndicatorAlert,
  type IndicatorCondition,
  indicatorFiredMessage,
  isIndicatorWaiting,
  makeIndicatorAlert,
  readIndicator,
  seriesKey,
} from "./indicatorAlerts";

/** 30 closes that fall steadily, so RSI sits near 0 and price is below its averages. */
const falling = Array.from({ length: 30 }, (_, i) => 130 - i);
/** The same, then a sharp run up that pushes RSI high and price over the 9 EMA. */
const rallied = [...falling, 104, 110, 118, 126, 134];

const rsiAbove70: IndicatorCondition = {
  kind: "rsi",
  direction: "above",
  level: 70,
};
const crossAboveEma9: IndicatorCondition = {
  kind: "average",
  direction: "above",
  line: "ema9",
};

function alertFor(condition: IndicatorCondition): IndicatorAlert {
  const result = makeIndicatorAlert(
    "aapl",
    "5m",
    condition,
    readIndicator(falling, condition),
    [],
    1,
  );
  if (typeof result === "string") throw new Error(result);
  return result;
}

describe("indicator alerts", () => {
  it("reads RSI and moving averages on the newest candle", () => {
    expect(readIndicator(falling, rsiAbove70)).toEqual({
      close: 101,
      value: 0,
    });
    // The 9 EMA of a steady fall sits 4 dollars above the last close.
    expect(readIndicator(falling, crossAboveEma9)?.value).toBeCloseTo(105, 0);
  });

  it("has no reading without enough candles", () => {
    expect(
      readIndicator(falling, {
        kind: "average",
        direction: "above",
        line: "sma50",
      }),
    ).toBeNull();
  });

  it("sets an alert only while its condition is still false", () => {
    const alert = alertFor(rsiAbove70);
    expect(alert).toMatchObject({ symbol: "AAPL", candles: "5m" });
    expect(describeIndicatorAlert(alert)).toBe(
      "AAPL's 5-minute RSI rises above 70",
    );
    const already = makeIndicatorAlert(
      "AAPL",
      "5m",
      { kind: "rsi", direction: "below", level: 30 },
      readIndicator(falling, rsiAbove70),
      [],
      1,
    );
    expect(already).toBe(
      "AAPL's 5-minute RSI is 0.0 already. Pick a level it hasn't reached, or \"rises above\".",
    );
  });

  it("explains a bad ticker, level, or missing history", () => {
    const reading = readIndicator(falling, rsiAbove70);
    expect(makeIndicatorAlert("??", "5m", rsiAbove70, reading, [], 1)).toBe(
      "Type a ticker symbol, like TSLA.",
    );
    expect(
      makeIndicatorAlert(
        "AAPL",
        "5m",
        { ...rsiAbove70, level: 120 },
        reading,
        [],
        1,
      ),
    ).toBe("Pick an RSI level between 1 and 99, like 70 or 30.");
    expect(makeIndicatorAlert("AAPL", "1D", rsiAbove70, null, [], 1)).toBe(
      "Not enough daily history for AAPL yet. Try daily candles or a shorter average.",
    );
  });

  it("goes off once the condition turns true, and only then", () => {
    const rsiAlert = alertFor(rsiAbove70);
    const emaAlert = alertFor(crossAboveEma9);
    const key = seriesKey(rsiAlert);
    const quiet = checkIndicatorAlerts(
      [rsiAlert, emaAlert],
      { [key]: falling },
      2,
    );
    expect(quiet.fired).toEqual([]);

    const result = checkIndicatorAlerts(
      [rsiAlert, emaAlert],
      { [key]: rallied },
      3,
    );
    expect(result.fired.map((alert) => alert.condition.kind)).toEqual([
      "rsi",
      "average",
    ]);
    expect(result.alerts.every((alert) => alert.firedAt === 3)).toBe(true);
    expect(indicatorFiredMessage(result.fired[1])).toMatch(
      /^📈 AAPL crossed above its 5-minute 9 EMA \(9 EMA \$\d+\.\d\d, price \$134\.00\)$/,
    );
    // Once gone off, it stays done.
    expect(
      checkIndicatorAlerts(result.alerts, { [key]: rallied }, 4).fired,
    ).toEqual([]);
  });

  it("goes off again after the condition turns false, when set to repeat", () => {
    const made = makeIndicatorAlert(
      "aapl",
      "5m",
      crossAboveEma9,
      readIndicator(falling, crossAboveEma9),
      [],
      1,
      true,
    );
    if (typeof made === "string") throw new Error(made);
    expect(describeIndicatorAlert(made)).toBe(
      "AAPL crosses above its 5-minute 9 EMA, every time",
    );
    const key = seriesKey(made);
    const first = checkIndicatorAlerts([made], { [key]: rallied }, 2);
    expect(first.fired).toHaveLength(1);
    expect(isIndicatorWaiting(first.alerts[0])).toBe(true);
    // Still above: no second alarm until it drops back under.
    const still = checkIndicatorAlerts(first.alerts, { [key]: rallied }, 3);
    expect(still.fired).toEqual([]);
    expect(still.alerts).toBe(first.alerts);
    const dropped = [...rallied, 100];
    const rearmed = checkIndicatorAlerts(first.alerts, { [key]: dropped }, 4);
    expect(rearmed.fired).toEqual([]);
    expect(rearmed.alerts[0].rearmed).toBe(true);
    const again = checkIndicatorAlerts(
      rearmed.alerts,
      { [key]: [...dropped, 140] },
      5,
    );
    expect(again.fired[0].fires).toBe(2);
    expect(indicatorFiredMessage(again.fired[0])).toMatch(/, time 2\)$/);
  });

  it("waits when its candles haven't loaded", () => {
    const alert = alertFor(rsiAbove70);
    expect(checkIndicatorAlerts([alert], {}, 2).fired).toEqual([]);
  });

  it("treats crossing below a line as the close under it", () => {
    const below: IndicatorCondition = {
      kind: "average",
      direction: "below",
      line: "ema9",
    };
    expect(conditionMet(below, { close: 99, value: 100 })).toBe(true);
    expect(conditionMet(below, { close: 100, value: 100 })).toBe(false);
  });
});
