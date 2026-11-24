/** Rows shown for each kind of streak, 1 to this many days (plus the current one if longer). */
export const SHOWN_LENGTHS = 7;
/** Streaks seen fewer times than this are too few to trust. */
export const MIN_TIMES = 20;

/** What followed every past streak of one length. */
export interface StreakRow {
  length: number;
  /** How many times a streak reached exactly this length (with a next day to look at). */
  times: number;
  /** Share of those times the next day closed higher. */
  nextUpShare: number;
  /** Average move over the next 5 days, or null with none 5 days on. */
  fiveDayAverage: number | null;
}

export interface StreakStats {
  /** The streak going into today, or null when the last close was flat. */
  current: { direction: "up" | "down"; length: number } | null;
  up: StreakRow[];
  down: StreakRow[];
}

/** The days in a row the close has risen (positive) or fallen (negative) at each close; 0 after a flat close. */
export function runLengths(closes: number[]): number[] {
  const runs = [0];
  for (let index = 1; index < closes.length; index++) {
    const move = Math.sign(closes[index] - closes[index - 1]);
    const previous = runs[index - 1];
    runs.push(
      move === 0 ? 0 : Math.sign(previous) === move ? previous + move : move,
    );
  }
  return runs;
}

/**
 * For every streak length, what the stock did next: how often the next day
 * closed higher and the average move over the next 5 days. A streak counts
 * once for each length it passes through, so a 3-day climb counts as a 1-,
 * a 2-, and a 3-day streak, each judged on the day after it reached that
 * length. The newest close has no next day, so the current streak isn't
 * counted in its own row.
 */
export function streakStats(closes: number[]): StreakStats {
  const runs = runLengths(closes);
  const last = runs[runs.length - 1] ?? 0;
  const current =
    last === 0
      ? null
      : {
          direction: last > 0 ? ("up" as const) : ("down" as const),
          length: Math.abs(last),
        };
  const longest = Math.max(SHOWN_LENGTHS, current?.length ?? 0);
  const rows = (sign: 1 | -1): StreakRow[] => {
    const result: StreakRow[] = [];
    for (let length = 1; length <= longest; length++) {
      let times = 0;
      let ups = 0;
      const fiveDay: number[] = [];
      for (let index = 0; index + 1 < closes.length; index++) {
        if (runs[index] !== sign * length) continue;
        times++;
        if (closes[index + 1] > closes[index]) ups++;
        if (index + 5 < closes.length) {
          fiveDay.push(closes[index + 5] / closes[index] - 1);
        }
      }
      if (times === 0) continue;
      result.push({
        length,
        times,
        nextUpShare: ups / times,
        fiveDayAverage: fiveDay.length
          ? fiveDay.reduce((sum, move) => sum + move, 0) / fiveDay.length
          : null,
      });
    }
    return result;
  };
  return { current, up: rows(1), down: rows(-1) };
}

/** The row for the streak going on now, if it has happened before. */
export function currentRow(stats: StreakStats): StreakRow | null {
  if (!stats.current) return null;
  const list = stats.current.direction === "up" ? stats.up : stats.down;
  return list.find((row) => row.length === stats.current!.length) ?? null;
}

/** A plain-words read of a row: too few, a coin flip, or which way it leaned. */
export function streakVerdict(row: StreakRow | null): string {
  if (!row || row.times < MIN_TIMES) return "Too few times to tell";
  if (row.nextUpShare > 0.55) return "Leaned higher";
  if (row.nextUpShare < 0.45) return "Leaned lower";
  return "About a coin flip";
}
