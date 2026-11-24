import { describe, expect, it } from "vitest";
import {
  defaultLayout,
  loadLayout,
  moveCard,
  normalizeLayout,
  saveLayout,
  setCardShown,
} from "./homeLayout";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("Home layout", () => {
  it("starts with every card shown in the usual order", () => {
    expect(defaultLayout()).toEqual({
      order: [
        "plan",
        "recap",
        "goals",
        "challenge",
        "review",
        "account",
        "markets",
        "positions",
        "correlation",
        "trades",
        "earnings",
        "events",
      ],
      hidden: [],
    });
  });

  it("moves a card up or down one place", () => {
    const moved = moveCard(defaultLayout(), "markets", -1);
    expect(moved.order.slice(0, 7)).toEqual([
      "plan",
      "recap",
      "goals",
      "challenge",
      "review",
      "markets",
      "account",
    ]);
    expect(moveCard(moved, "markets", 1)).toEqual(defaultLayout());
  });

  it("leaves the first and last cards where they are at the ends", () => {
    const layout = defaultLayout();
    expect(moveCard(layout, "plan", -1)).toBe(layout);
    expect(moveCard(layout, "events", 1)).toBe(layout);
  });

  it("hides a card once and shows it again", () => {
    let layout = setCardShown(defaultLayout(), "markets", false);
    layout = setCardShown(layout, "markets", false);
    expect(layout.hidden).toEqual(["markets"]);
    expect(setCardShown(layout, "markets", true).hidden).toEqual([]);
  });

  it("repairs a saved layout: drops unknown cards and adds new ones at the end", () => {
    expect(
      normalizeLayout({
        order: ["trades", "gone", "account", "trades"],
        hidden: ["gone", "account"],
      }),
    ).toEqual({
      order: [
        "trades",
        "account",
        "plan",
        "recap",
        "goals",
        "challenge",
        "review",
        "markets",
        "positions",
        "correlation",
        "earnings",
        "events",
      ],
      hidden: ["account"],
    });
  });

  it("remembers the layout, and survives a damaged save", () => {
    const storage = memoryStorage();
    const layout = setCardShown(
      moveCard(defaultLayout(), "trades", -1),
      "review",
      false,
    );
    saveLayout(storage, layout);
    expect(loadLayout(storage)).toEqual(layout);
    storage.setItem("paper-home-layout-v1", "{oops");
    expect(loadLayout(storage)).toEqual(defaultLayout());
  });
});
