import { describe, expect, it } from "vitest";
import { eventMarkers } from "./chartEvents";
import type { EconomicEvent } from "./economicCalendar";
import type { Candle, EarningsMove } from "./marketApi";

const at = (date: string, hhmm = "00:00") =>
  Date.parse(`${date}T${hhmm}:00Z`) / 1000;
const candle = (time: number): Candle => ({
  time,
  open: 1,
  high: 1,
  low: 1,
  close: 1,
  volume: 1,
});
const move = (reactionDate: string, change: number): EarningsMove => ({
  reportedAt: 0,
  reactionDate,
  before: 100,
  after: 100 * (1 + change),
  change,
});
const event = (date: string, kind: EconomicEvent["kind"]): EconomicEvent => ({
  date,
  time: "8:30 AM",
  kind,
  title: "",
  detail: "",
});

const daily = ["2026-10-29", "2026-10-30", "2026-11-02"].map((d) =>
  candle(at(d)),
);

describe("eventMarkers", () => {
  it("puts an earnings flag above the reaction day, colored by the move", () => {
    const { markers, flags } = eventMarkers(
      daily,
      [move("2026-10-30", -0.081)],
      [],
    );
    expect(markers).toEqual([
      {
        time: at("2026-10-30"),
        position: "aboveBar",
        shape: "square",
        color: "#ef5350",
        text: "E −8.1%",
      },
    ]);
    expect(flags).toEqual([
      { time: at("2026-10-30"), date: "2026-10-30", label: "E −8.1%" },
    ]);
    expect(
      eventMarkers(daily, [move("2026-10-30", 0.052)], []).markers[0].text,
    ).toBe("E +5.2%");
  });

  it("puts Fed, CPI, and jobs flags below their days", () => {
    const { markers } = eventMarkers(
      daily,
      [],
      [event("2026-11-02", "jobs"), event("2026-10-29", "fed")],
    );
    expect(markers.map((m) => [m.text, m.position])).toEqual([
      ["Fed", "belowBar"],
      ["Jobs", "belowBar"],
    ]);
  });

  it("uses the first candle of the day on intraday charts", () => {
    const minutes = [
      candle(at("2026-11-02", "09:30")),
      candle(at("2026-11-02", "09:31")),
      candle(at("2026-11-03", "09:30")),
    ];
    const { markers } = eventMarkers(minutes, [], [event("2026-11-03", "cpi")]);
    expect(markers.map((m) => m.time)).toEqual([at("2026-11-03", "09:30")]);
  });

  it("moves a report on a market holiday to the next trading day", () => {
    // Good Friday, Apr 3, 2026: the jobs report came out with the market closed.
    const week = ["2026-04-02", "2026-04-06"].map((d) => candle(at(d)));
    const { markers } = eventMarkers(week, [], [event("2026-04-03", "jobs")]);
    expect(markers.map((m) => m.time)).toEqual([at("2026-04-06")]);
    // But not across a long gap in the data.
    const gap = ["2026-04-02", "2026-04-20"].map((d) => candle(at(d)));
    expect(
      eventMarkers(gap, [], [event("2026-04-03", "jobs")]).markers,
    ).toEqual([]);
  });

  it("skips an event just before the chart's first candle", () => {
    // Oct 27 is 2 days before the first candle: it isn't on this chart.
    expect(
      eventMarkers(daily, [], [event("2026-10-27", "fed")]).markers,
    ).toEqual([]);
  });

  it("skips dates outside the chart and keeps flags in time order", () => {
    const { markers } = eventMarkers(
      daily,
      [move("2026-11-02", 0.01), move("2025-01-01", 0.2)],
      [event("2026-10-29", "cpi"), event("2027-01-01", "fed")],
    );
    expect(markers.map((m) => m.text)).toEqual(["CPI", "E +1.0%"]);
  });
});
