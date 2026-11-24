import { describe, expect, it } from "vitest";
import {
  desktopState,
  desktopWanted,
  notificationText,
  setDesktopWanted,
  shouldNotify,
} from "./desktopAlerts";

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("desktop alerts switch", () => {
  it("starts off and remembers the choice", () => {
    const storage = memory();
    expect(desktopWanted(storage)).toBe(false);
    setDesktopWanted(storage, true);
    expect(desktopWanted(storage)).toBe(true);
    setDesktopWanted(storage, false);
    expect(desktopWanted(storage)).toBe(false);
  });

  it("is on only when chosen and allowed by the browser", () => {
    expect(desktopState(true, "granted")).toBe("on");
    expect(desktopState(false, "granted")).toBe("off");
    expect(desktopState(true, "default")).toBe("off");
    expect(desktopState(true, "denied")).toBe("blocked");
    expect(desktopState(false, "denied")).toBe("blocked");
    expect(desktopState(true, "unsupported")).toBe("unsupported");
  });
});

describe("shouldNotify", () => {
  const on = { wanted: true, permission: "granted" as const };

  it("notifies when the app is in another tab or behind other windows", () => {
    expect(shouldNotify({ ...on, hidden: true, focused: false })).toBe(true);
    expect(shouldNotify({ ...on, hidden: false, focused: false })).toBe(true);
  });

  it("stays quiet while you're looking at the app", () => {
    expect(shouldNotify({ ...on, hidden: false, focused: true })).toBe(false);
  });

  it("stays quiet when switched off or not allowed", () => {
    const away = { hidden: true, focused: false };
    expect(
      shouldNotify({ ...away, wanted: false, permission: "granted" }),
    ).toBe(false);
    expect(shouldNotify({ ...away, wanted: true, permission: "denied" })).toBe(
      false,
    );
    expect(shouldNotify({ ...away, wanted: true, permission: "default" })).toBe(
      false,
    );
  });
});

describe("notificationText", () => {
  it("drops the leading emoji from the in-app message", () => {
    expect(notificationText("🔔 AAPL reached $355.00 (now $355.12)")).toBe(
      "AAPL reached $355.00 (now $355.12)",
    );
    expect(notificationText("📈 AAPL's 5-minute RSI rose above 70")).toBe(
      "AAPL's 5-minute RSI rose above 70",
    );
    expect(notificationText("Stop loss hit: sold 10 AAPL")).toBe(
      "Stop loss hit: sold 10 AAPL",
    );
  });
});
