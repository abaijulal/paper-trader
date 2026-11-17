import type { ClosedTrade } from "./tradeStats";

/** The mistakes a trader can tick when reviewing a closed trade. */
export const MISTAKES = [
  { id: "chased", name: "Chased the entry" },
  { id: "no-stop", name: "No stop, or moved my stop" },
  { id: "held-loser", name: "Held a loser too long" },
  { id: "sold-early", name: "Sold a winner too early" },
  { id: "too-big", name: "Position too big" },
  { id: "off-plan", name: "Not in my plan" },
  { id: "revenge", name: "Revenge or FOMO trade" },
] as const;

export type MistakeId = (typeof MISTAKES)[number]["id"];

export const mistakeName = (id: string) =>
  MISTAKES.find((mistake) => mistake.id === id)?.name ?? id;

export interface MistakeRow {
  id: string;
  name: string;
  trades: number;
  /** Total profit or loss of the trades tagged with it. */
  pnl: number;
}

export interface MistakeReport {
  /** Each mistake ticked at least once, costliest first. */
  rows: MistakeRow[];
  /** Closed trades with a note or a mistake ticked. */
  reviewed: number;
  /** Reviewed trades with no mistake ticked, and their average result. */
  clean: { trades: number; average: number | null };
  /** Trades with at least one mistake, and their average result. */
  withMistakes: { trades: number; average: number | null };
}

const average = (values: number[]) =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * How often each mistake was ticked and what those trades made or lost. A
 * trade with two mistakes counts toward both, so the rows can add up to more
 * than the total.
 */
export function mistakeReport(closed: ClosedTrade[]): MistakeReport {
  const reviewed = closed.filter(
    (trade) => trade.journal || (trade.mistakes?.length ?? 0) > 0,
  );
  const rows = new Map<string, MistakeRow>();
  for (const trade of reviewed) {
    for (const id of trade.mistakes ?? []) {
      const row = rows.get(id) ?? {
        id,
        name: mistakeName(id),
        trades: 0,
        pnl: 0,
      };
      row.trades += 1;
      row.pnl += trade.pnl;
      rows.set(id, row);
    }
  }
  const tagged = reviewed.filter((trade) => (trade.mistakes?.length ?? 0) > 0);
  const clean = reviewed.filter((trade) => !trade.mistakes?.length);
  return {
    rows: [...rows.values()].sort(
      (a, b) => a.pnl - b.pnl || b.trades - a.trades,
    ),
    reviewed: reviewed.length,
    clean: {
      trades: clean.length,
      average: average(clean.map((trade) => trade.pnl)),
    },
    withMistakes: {
      trades: tagged.length,
      average: average(tagged.map((trade) => trade.pnl)),
    },
  };
}
