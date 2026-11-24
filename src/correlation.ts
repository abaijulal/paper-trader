import type { Account } from "./portfolio";

/** Daily moves compared: about three months of trading days. */
export const CORRELATION_DAYS = 63;
/** Fewer shared days than this says too little. */
const MIN_DAYS = 20;
/** At or above this, two positions count as the same bet (at or below minus this, as a hedge). */
export const STRONG = 0.7;

/** A stock you're betting will rise (1) or fall (-1). */
export interface Holding {
  symbol: string;
  direction: 1 | -1;
}

/**
 * What each held stock is a bet on, from shares and options together: shares
 * and calls bought or puts sold bet on a rise; shorts, puts bought, and calls
 * sold bet on a fall. A stock whose positions cancel out is left out.
 */
export function holdingsOf(
  account: Pick<Account, "positions" | "options">,
): Holding[] {
  const lean = new Map<string, number>();
  const add = (symbol: string, vote: number) =>
    lean.set(symbol, (lean.get(symbol) ?? 0) + vote);
  for (const position of Object.values(account.positions)) {
    add(position.symbol, Math.sign(position.quantity));
  }
  for (const option of Object.values(account.options)) {
    const bullish = option.type === "call" ? 1 : -1;
    add(option.underlying, bullish * Math.sign(option.quantity));
  }
  return [...lean]
    .filter(([, vote]) => vote !== 0)
    .map(([symbol, vote]) => ({
      symbol,
      direction: vote > 0 ? (1 as const) : (-1 as const),
    }))
    .sort((a, b) => a.symbol.localeCompare(b.symbol));
}

/** Each day's percent move, keyed by the day (days since 1970). */
export function dailyMoves(
  candles: Array<{ time: number; close: number }>,
): Map<number, number> {
  const moves = new Map<number, number>();
  for (let index = 1; index < candles.length; index++) {
    const before = candles[index - 1].close;
    if (before > 0) {
      moves.set(
        Math.floor(candles[index].time / 86_400),
        candles[index].close / before - 1,
      );
    }
  }
  return moves;
}

/**
 * How closely two stocks' daily moves line up over their last shared `days`:
 * 1 always together, 0 unrelated, -1 always opposite. Null with too few days
 * or a stock that never moved.
 */
export function correlation(
  a: Map<number, number>,
  b: Map<number, number>,
  days = CORRELATION_DAYS,
): number | null {
  const shared = [...a.keys()]
    .filter((day) => b.has(day))
    .sort((x, y) => x - y)
    .slice(-days);
  if (shared.length < MIN_DAYS) return null;
  const xs = shared.map((day) => a.get(day)!);
  const ys = shared.map((day) => b.get(day)!);
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const meanX = mean(xs);
  const meanY = mean(ys);
  let together = 0;
  let spreadX = 0;
  let spreadY = 0;
  for (let index = 0; index < xs.length; index++) {
    const dx = xs[index] - meanX;
    const dy = ys[index] - meanY;
    together += dx * dy;
    spreadX += dx * dx;
    spreadY += dy * dy;
  }
  if (spreadX === 0 || spreadY === 0) return null;
  return together / Math.sqrt(spreadX * spreadY);
}

export interface CorrelationReport {
  holdings: Holding[];
  /** matrix[i][j]: how stock i and stock j move together (null when unknown, 1 on the diagonal). */
  matrix: Array<Array<number | null>>;
  /** Positions that are really one bet: linked by moves that help or hurt them together. */
  groups: Array<{ holdings: Holding[]; average: number }>;
  /** Pairs where one position's loss is mostly the other's gain. */
  hedges: Array<{ a: Holding; b: Holding; value: number }>;
}

/**
 * Which positions are the same bet. Two positions are "together" when their
 * stocks move alike and you bet the same way on both (or move opposite and
 * you bet opposite ways), so they win and lose at the same time.
 */
export function correlationReport(
  holdings: Holding[],
  moves: Map<string, Map<number, number>>,
): CorrelationReport {
  const count = holdings.length;
  const matrix = holdings.map((row, i) =>
    holdings.map((column, j) => {
      if (i === j) return 1;
      const a = moves.get(row.symbol);
      const b = moves.get(column.symbol);
      return a && b ? correlation(a, b) : null;
    }),
  );
  /** How much the two positions win and lose together, after your directions. */
  const effective = (i: number, j: number) => {
    const value = matrix[i][j];
    return value === null
      ? null
      : value * holdings[i].direction * holdings[j].direction;
  };

  // Join positions that win and lose together into groups.
  const parent = holdings.map((_, index) => index);
  const root = (index: number): number =>
    parent[index] === index ? index : (parent[index] = root(parent[index]));
  const hedges: CorrelationReport["hedges"] = [];
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const value = effective(i, j);
      if (value === null) continue;
      if (value >= STRONG) parent[root(i)] = root(j);
      if (value <= -STRONG) {
        hedges.push({ a: holdings[i], b: holdings[j], value });
      }
    }
  }
  const members = new Map<number, number[]>();
  holdings.forEach((_, index) => {
    const list = members.get(root(index)) ?? [];
    list.push(index);
    members.set(root(index), list);
  });
  const groups = [...members.values()]
    .filter((indexes) => indexes.length > 1)
    .map((indexes) => {
      const values: number[] = [];
      for (const i of indexes) {
        for (const j of indexes) {
          const value = i < j ? effective(i, j) : null;
          if (value !== null) values.push(value);
        }
      }
      return {
        holdings: indexes.map((index) => holdings[index]),
        average: values.reduce((sum, v) => sum + v, 0) / values.length,
      };
    })
    .sort((a, b) => b.holdings.length - a.holdings.length);
  return { holdings, matrix, groups, hedges };
}

/** "AAPL", or "TSLA (short)" for a bet on a fall. */
export const holdingLabel = (holding: Holding) =>
  holding.direction > 0 ? holding.symbol : `${holding.symbol} (short)`;

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  return names.length <= 2
    ? names.join(" and ")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * The card's sentences, most important first: groups that are one bet, then
 * hedges, or a note that the positions are spread out.
 */
export function correlationSentences(
  report: CorrelationReport,
  sectorOf: (symbol: string) => string,
): string[] {
  const count = report.holdings.length;
  if (count < 2) return [];
  const sentences = report.groups.map((group) => {
    const names = joinNames(group.holdings.map(holdingLabel));
    const sectors = new Set(group.holdings.map((h) => sectorOf(h.symbol)));
    const [sector] = sectors;
    const bet =
      sectors.size === 1 && sector !== "Other" && sector !== "Index funds"
        ? `one bet on ${sector.toLowerCase()}`
        : "really one bet";
    const size =
      group.holdings.length === 2
        ? "These 2"
        : `These ${group.holdings.length}`;
    return `⚠️ ${names}: ${size} win and lose together (${group.average.toFixed(2)}), so they're ${bet}.`;
  });
  for (const hedge of report.hedges) {
    sentences.push(
      `🛡️ ${holdingLabel(hedge.a)} and ${holdingLabel(hedge.b)} mostly cancel out: when one loses, the other tends to gain.`,
    );
  }
  if (sentences.length === 0) {
    sentences.push(
      `✅ Your ${count} positions move fairly independently, so one bad day for a stock won't sink them all.`,
    );
  }
  return sentences;
}
