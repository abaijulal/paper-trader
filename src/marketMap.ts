import { sectorOf } from "./sectors";

export interface MapStock {
  symbol: string;
  /** Today's change as a fraction (0.01 = +1%), or null before a price arrives. */
  move: number | null;
}

export interface MapSector {
  sector: string;
  /** The average move of its stocks that have prices, or null if none do. */
  average: number | null;
  stocks: MapStock[];
}

/** Moves of this size or bigger get the strongest color. */
const FULL_COLOR_MOVE = 0.03;

/** A tile's background: green for up, red for down, stronger for bigger moves. */
export function heatColor(move: number | null, fullAt = FULL_COLOR_MOVE) {
  if (move === null) return "";
  const strength = Math.min(Math.abs(move) / fullAt, 1);
  const alpha = (0.15 + strength * 0.6).toFixed(2);
  return move >= 0
    ? `rgba(38, 166, 154, ${alpha})`
    : `rgba(239, 83, 80, ${alpha})`;
}

const byMove = (a: number | null, b: number | null) =>
  (b ?? -Infinity) - (a ?? -Infinity);

/** Groups stocks by sector, best sector first and best stock first within each. */
export function marketMap(
  symbols: string[],
  moveOf: (symbol: string) => number | null,
): MapSector[] {
  const groups = new Map<string, MapStock[]>();
  for (const symbol of symbols) {
    const sector = sectorOf(symbol);
    groups.set(sector, [
      ...(groups.get(sector) ?? []),
      { symbol, move: moveOf(symbol) },
    ]);
  }
  return [...groups]
    .map(([sector, stocks]) => {
      const priced = stocks
        .map((stock) => stock.move)
        .filter((move): move is number => move !== null);
      return {
        sector,
        average: priced.length
          ? priced.reduce((sum, move) => sum + move, 0) / priced.length
          : null,
        stocks: stocks.sort((a, b) => byMove(a.move, b.move)),
      };
    })
    .sort((a, b) => byMove(a.average, b.average));
}

/** One line on the day: how many are up, and the best and worst sectors. */
export function mapSummary(sectors: MapSector[]): string | null {
  const moves = sectors
    .flatMap((sector) => sector.stocks.map((stock) => stock.move))
    .filter((move): move is number => move !== null);
  const ranked = sectors.filter((sector) => sector.average !== null);
  if (moves.length === 0 || ranked.length === 0) return null;
  const percent = (move: number) =>
    `${move >= 0 ? "+" : "−"}${Math.abs(move * 100).toFixed(1)}%`;
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  const up = moves.filter((move) => move > 0).length;
  return `${up} of ${moves.length} up · strongest ${best.sector} ${percent(best.average!)} · weakest ${worst.sector} ${percent(worst.average!)}`;
}
