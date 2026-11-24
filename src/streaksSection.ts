import { fetchChart } from "./marketApi";
import {
  currentRow,
  MIN_TIMES,
  type StreakRow,
  streakStats,
  streakVerdict,
} from "./streaks";

const cache = new Map<string, Promise<number[] | null>>();

/** Five years of daily closes, loaded once a session per stock. */
function loadCloses(symbol: string): Promise<number[] | null> {
  let saved = cache.get(symbol);
  if (!saved) {
    saved = fetchChart(symbol, "5Y")
      .then((data) => data.candles.map((candle) => candle.close))
      .catch(() => {
        cache.delete(symbol);
        return null;
      });
    cache.set(symbol, saved);
  }
  return saved;
}

const signed = (fraction: number) =>
  `${fraction >= 0 ? "+" : "−"}${Math.abs(fraction * 100).toFixed(2)}%`;

function tile(name: string, value: string, tone = ""): HTMLDivElement {
  const box = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = name;
  const detail = document.createElement("dd");
  detail.textContent = value;
  if (tone) detail.className = tone;
  box.append(term, detail);
  return box;
}

function column(
  title: string,
  rows: StreakRow[],
  kind: "up" | "down",
  highlight: number | null,
): HTMLElement {
  const box = document.createElement("div");
  box.className = "streak-column";
  const heading = document.createElement("h4");
  heading.textContent = title;
  box.append(heading);
  for (const row of rows) {
    const line = document.createElement("div");
    line.className = `streak-row${row.times < MIN_TIMES ? " thin" : ""}`;
    const label = document.createElement("span");
    label.textContent = `${row.length} day${row.length > 1 ? "s" : ""}`;
    const bar = document.createElement("div");
    bar.className = `streak-bar${row.length === highlight ? " now" : ""}`;
    const fill = document.createElement("span");
    fill.className = kind;
    fill.style.width = `${Math.round(row.nextUpShare * 100)}%`;
    const half = document.createElement("i");
    bar.append(fill, half);
    bar.title = `After ${row.times} ${row.length}-day ${kind === "up" ? "green" : "red"} streaks: next day higher ${Math.round(row.nextUpShare * 100)}% of the time${row.fiveDayAverage === null ? "" : `, ${signed(row.fiveDayAverage)} on average 5 days later`}.`;
    const value = document.createElement("span");
    value.textContent = `${Math.round(row.nextUpShare * 100)}% · ${row.times}×`;
    line.append(label, bar, value);
    box.append(line);
  }
  return box;
}

/**
 * The streaks part of the About tab: how many days in a row the stock has
 * gone up or down, and what happened after every past streak like it over
 * five years. Fills in once the prices load; `stillShown` drops a late reply
 * for a stock that's no longer open.
 */
export function streaksSection(
  symbol: string,
  stillShown: () => boolean,
): HTMLElement {
  const box = document.createElement("section");
  box.className = "about-streaks";
  const heading = document.createElement("h4");
  heading.className = "about-streaks-title";
  heading.textContent = "Green and red streaks";
  const status = document.createElement("p");
  status.className = "muted";
  status.textContent = "Loading 5 years of closes…";
  box.append(heading, status);

  void loadCloses(symbol).then((closes) => {
    if (!stillShown()) return;
    if (!closes || closes.length < 30) {
      status.textContent = "Not enough price history for streaks.";
      return;
    }
    const stats = streakStats(closes);
    const row = currentRow(stats);
    const streak = stats.current;
    heading.textContent = streak
      ? `${symbol} is ${streak.direction} ${streak.length} day${streak.length > 1 ? "s" : ""} in a row`
      : `${symbol} closed flat last time: no streak right now`;
    status.textContent = row
      ? `After the ${row.times} other time${row.times === 1 ? "" : "s"} ${symbol} ${streak!.direction === "up" ? "rose" : "fell"} ${streak!.length} day${streak!.length > 1 ? "s" : ""} in a row (last 5 years):`
      : streak
        ? `${symbol} hasn't had a streak this long in 5 years.`
        : "What happened after its past streaks (last 5 years):";
    const parts: HTMLElement[] = [];
    if (row) {
      const tiles = document.createElement("dl");
      tiles.className = "streak-tiles";
      tiles.append(
        tile("Next day higher", `${Math.round(row.nextUpShare * 100)}%`),
        tile(
          "Average 5 days later",
          row.fiveDayAverage === null ? "—" : signed(row.fiveDayAverage),
          row.fiveDayAverage === null
            ? ""
            : row.fiveDayAverage >= 0
              ? "up"
              : "down",
        ),
        tile("Verdict", streakVerdict(row)),
      );
      parts.push(tiles);
    }
    const columns = document.createElement("div");
    columns.className = "streak-columns";
    columns.append(
      column(
        "After green streaks",
        stats.up,
        "up",
        streak?.direction === "up" ? streak.length : null,
      ),
      column(
        "After red streaks",
        stats.down,
        "down",
        streak?.direction === "down" ? streak.length : null,
      ),
    );
    const note = document.createElement("p");
    note.className = "muted about-hint";
    note.textContent = `Bars show how often the next day closed higher; the dashed line is 50%. Grey rows happened fewer than ${MIN_TIMES} times, too few to trust. Streaks are mostly a coin flip: a reality check, not a signal.`;
    parts.push(columns, note);
    box.append(...parts);
  });
  return box;
}
