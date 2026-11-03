import { describe, expect, it } from "vitest";
import {
  checkAlerts,
  describeAlert,
  firedMessage,
  loadAlerts,
  makeAlert,
  type PriceAlert,
} from "./alerts";

function alertAt(price: string, current: number): PriceAlert {
  const result = makeAlert("tsla", price, current, [], 1000);
  if (typeof result === "string") throw new Error(result);
  return result;
}

describe("setting a price alert", () => {
  it("waits for a rise when the price is above today's", () => {
    const alert = alertAt("400", 390);
    expect(alert.symbol).toBe("TSLA");
    expect(alert.direction).toBe("above");
    expect(describeAlert(alert)).toBe("TSLA rises to $400.00");
  });

  it("waits for a fall when the price is below today's", () => {
    expect(alertAt("$380.5", 390).direction).toBe("below");
  });

  it("explains bad input instead of setting an alert", () => {
    expect(makeAlert("", "400", 390, [], 0)).toBe(
      "Type a ticker symbol, like TSLA.",
    );
    expect(makeAlert("TSLA", "abc", 390, [], 0)).toBe(
      "Type the price to watch for, like 400.",
    );
    expect(makeAlert("TSLA", "-5", 390, [], 0)).toBe(
      "Type the price to watch for, like 400.",
    );
    expect(makeAlert("TSLA", "390", 390, [], 0)).toContain(
      "Pick a price above or below it.",
    );
    expect(makeAlert("ZZZZ", "10", undefined, [], 0)).toContain(
      "Couldn't get ZZZZ's price",
    );
  });
});

describe("checking alerts", () => {
  it("goes off once when the price rises to the level", () => {
    const list = [alertAt("400", 390)];
    expect(checkAlerts(list, { TSLA: 399.99 }, 2000).fired).toEqual([]);

    const hit = checkAlerts(list, { TSLA: 400.12 }, 3000);
    expect(hit.fired).toHaveLength(1);
    expect(firedMessage(hit.fired[0])).toBe(
      "🔔 TSLA reached $400.00 (now $400.12)",
    );
    // Already done: it doesn't go off again.
    expect(checkAlerts(hit.alerts, { TSLA: 401 }, 4000).fired).toEqual([]);
  });

  it("goes off when the price falls to the level", () => {
    const list = [alertAt("380", 390)];
    expect(checkAlerts(list, { TSLA: 381 }, 2000).fired).toEqual([]);
    expect(checkAlerts(list, { TSLA: 379 }, 2000).fired).toHaveLength(1);
  });

  it("ignores stocks with no price yet", () => {
    const list = [alertAt("400", 390)];
    expect(checkAlerts(list, { AAPL: 500 }, 2000).alerts).toBe(list);
  });

  it("drops broken saved alerts", () => {
    const saved = JSON.stringify([
      alertAt("400", 390),
      { symbol: "X" },
      "junk",
    ]);
    expect(loadAlerts({ getItem: () => saved })).toHaveLength(1);
    expect(loadAlerts({ getItem: () => "{bad" })).toEqual([]);
  });
});
