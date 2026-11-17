/** Snapshots of account value over time, for Home's chart and "today" change. */
export interface Snapshot {
  /** Milliseconds since 1970. */
  time: number;
  value: number;
}

export const SNAPSHOT_GAP_MS = 60_000;
const MAX_SNAPSHOTS = 5000;

/**
 * A history the chart can draw: real numbers only, oldest first, one per
 * time, and nothing after `now`. A computer clock that was set ahead, even
 * once, would otherwise leave a point "from the future" that breaks the chart.
 */
export function cleanHistory(history: unknown, now: number): Snapshot[] {
  if (!Array.isArray(history)) return [];
  const byTime = new Map<number, number>();
  for (const item of history) {
    const { time, value } = (item ?? {}) as Partial<Snapshot>;
    if (
      typeof time === "number" &&
      typeof value === "number" &&
      Number.isFinite(time) &&
      Number.isFinite(value) &&
      time <= now
    ) {
      byTime.set(time, value);
    }
  }
  return [...byTime.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([time, value]) => ({ time, value }));
}

/** Adds a snapshot unless the last one is under a minute old; `force` (after a trade) always adds. */
export function addSnapshot(
  history: Snapshot[],
  snapshot: Snapshot,
  force = false,
): Snapshot[] {
  // Points later than this one (a clock that was ahead) would put the chart out of order.
  if (history.some((item) => item.time >= snapshot.time)) {
    history = history.filter((item) => item.time < snapshot.time);
  }
  const last = history[history.length - 1];
  if (!force && last && snapshot.time - last.time < SNAPSHOT_GAP_MS) {
    return history;
  }
  return [...history, snapshot].slice(-MAX_SNAPSHOTS);
}

/** The value to measure today's change from: the last snapshot before today, else the first today. */
export function startOfDayValue(history: Snapshot[], now: Date): number | null {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const before = history.filter(
    (snapshot) => snapshot.time < midnight.getTime(),
  );
  if (before.length > 0) return before[before.length - 1].value;
  return history[0]?.value ?? null;
}
