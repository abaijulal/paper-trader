import type { Trade } from "./portfolio";
import { closedTrades } from "./tradeStats";

/** The Log's setup and mistake filters. */
export interface ReviewFilter {
  /** "all", "none" (no setup tagged), or a setup's name. */
  setup: string;
  /** "all", "any" (at least one mistake ticked), or a mistake's id. */
  mistake: string;
}

/**
 * The setup each closing trade belongs to, by its id: a sell or cover carries
 * no setup itself, so it takes the setup tagged on the trade it closed.
 */
export function closingSetups(trades: Trade[]): Map<string, string> {
  const setups = new Map<string, string>();
  for (const closed of closedTrades(trades)) {
    if (closed.setup) setups.set(closed.tradeId, closed.setup);
  }
  return setups;
}

/** The setup a trade belongs to: its own tag when it opened, else the one it closed. */
export const setupOf = (trade: Trade, setups: Map<string, string>) =>
  trade.setup ?? setups.get(trade.id);

/**
 * Whether a trade passes the filters. The setup filter keeps both halves of
 * a trade (the buy and the sell that closed it); the mistake filter keeps the
 * closing trades where mistakes are ticked.
 */
export function matchesReview(
  trade: Trade,
  filter: ReviewFilter,
  setups: Map<string, string>,
): boolean {
  const setup = setupOf(trade, setups);
  const setupOk =
    filter.setup === "all" ||
    (filter.setup === "none" ? setup === undefined : setup === filter.setup);
  const mistakes = trade.mistakes ?? [];
  const mistakeOk =
    filter.mistake === "all" ||
    (filter.mistake === "any"
      ? mistakes.length > 0
      : mistakes.includes(filter.mistake));
  return setupOk && mistakeOk;
}

/** The setups used in the trades, for the menu, in alphabetical order. */
export function setupsUsed(trades: Trade[]): string[] {
  return [
    ...new Set(
      trades
        .map((trade) => trade.setup)
        .filter((setup): setup is string => Boolean(setup)),
    ),
  ].sort();
}
