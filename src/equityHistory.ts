/** Snapshots of account value over time, for Home's chart and "today" change. */
export interface Snapshot {
  /** Milliseconds since 1970. */
  time: number;
  value: number;
}

export const SNAPSHOT_GAP_MS = 60_000;
const MAX_SNAPSHOTS = 5000;

/** Adds a snapshot unless the last one is under a minute old; `force` (after a trade) always adds. */
export function addSnapshot(
  history: Snapshot[],
  snapshot: Snapshot,
  force = false,
): Snapshot[] {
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
