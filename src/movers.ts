import type { Mover } from "./marketApi";

/** 24430590 becomes "24.4M", 950000 "950K". */
export function shortCount(value: number): string {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${Math.round(value / 1e3)}K`;
  return String(Math.round(value));
}

/**
 * How today's volume compares with a usual day, e.g. 4.0 for four times as
 * many shares traded. Null when the usual volume isn't known.
 */
export function relativeVolume(mover: Mover): number | null {
  return mover.averageVolume && mover.averageVolume > 0
    ? mover.volume / mover.averageVolume
    : null;
}

/** A short plain-words note on why a mover might be worth a look, or "". */
export function moverNote(mover: Mover): string {
  const relative = relativeVolume(mover);
  const notes: string[] = [];
  if (relative !== null && relative >= 3) {
    notes.push(`${relative.toFixed(1)}× its usual volume`);
  }
  if (mover.price < 5) notes.push("under $5: moves fast, wide spreads");
  return notes.join(" · ");
}
