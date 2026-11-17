import { describe, expect, it } from "vitest";
import { shortcutFor } from "./shortcuts";

const press = (key: string, extra = {}) =>
  shortcutFor({
    key,
    modified: false,
    typing: false,
    replaying: false,
    ...extra,
  });

describe("Trade page shortcuts", () => {
  it("maps the number keys to candle sizes", () => {
    expect(press("1")).toEqual({ kind: "timeframe", timeframe: "1m" });
    expect(press("5")).toEqual({ kind: "timeframe", timeframe: "1D" });
    expect(press("6")).toBeNull();
  });

  it("reads letters in either case", () => {
    expect(press("b")).toEqual({ kind: "focus", target: "buy" });
    expect(press("S")).toEqual({ kind: "focus", target: "sell" });
  });

  it("does nothing while you type, so a ticker with a B in it is safe", () => {
    expect(press("b", { typing: true })).toBeNull();
    expect(press("1", { typing: true })).toBeNull();
  });

  it("still lets Esc out of a text box", () => {
    expect(press("Escape", { typing: true })).toEqual({ kind: "close" });
  });

  it("leaves the browser's own shortcuts alone", () => {
    expect(press("r", { modified: true })).toBeNull();
  });

  it("won't change the candle size in the middle of a replay", () => {
    expect(press("2", { replaying: true })).toBeNull();
    expect(press("r", { replaying: true })).toEqual({
      kind: "toggle",
      target: "replay",
    });
  });

  it("zooms with plus, minus, and zero", () => {
    expect(press("=")).toEqual({ kind: "zoom", target: "in" });
    expect(press("-")).toEqual({ kind: "zoom", target: "out" });
    expect(press("0")).toEqual({ kind: "zoom", target: "fit" });
  });
});
