import {
  correlationReport,
  correlationSentences,
  dailyMoves,
  holdingLabel,
  holdingsOf,
  STRONG,
} from "./correlation";
import { element } from "./dom";
import { fetchChart } from "./marketApi";
import { sectorOf } from "./sectors";
import { store } from "./store";

/** Daily candles change once a day; reuse them for this long. */
const FRESH_MS = 30 * 60_000;
const cache = new Map<
  string,
  { at: number; moves: Promise<Map<number, number> | null> }
>();

function loadMoves(symbol: string): Promise<Map<number, number> | null> {
  const saved = cache.get(symbol);
  if (saved && Date.now() - saved.at < FRESH_MS) return saved.moves;
  const moves = fetchChart(symbol, "1D")
    .then((data) => dailyMoves(data.candles))
    .catch(() => {
      // Forget the failure so the next refresh tries again.
      cache.delete(symbol);
      return null;
    });
  cache.set(symbol, { at: Date.now(), moves });
  return moves;
}

/**
 * The "How your positions move together" card on Home: warns when several
 * positions are really one bet, and shows a grid of how each pair moves.
 * Call `refresh` when Home opens or what you hold changes.
 */
export function createCorrelationCard(openSymbol: (symbol: string) => void) {
  const summary = element("correlation-summary");
  const grid = element("correlation-grid");
  const empty = element("correlation-empty");
  const colorKey = element("correlation-key");
  let version = 0;
  /** What was last shown, so price ticks don't reload the card. */
  let shownKey: string | null = null;

  function showEmpty(text: string) {
    summary.replaceChildren();
    grid.replaceChildren();
    grid.hidden = true;
    colorKey.hidden = true;
    empty.hidden = false;
    empty.textContent = text;
  }

  function headerCell(text: string, symbol: string) {
    const cell = document.createElement("th");
    cell.scope = "col";
    const link = document.createElement("a");
    link.href = "#trade";
    link.className = "symbol-link";
    link.textContent = text;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openSymbol(symbol);
    });
    cell.append(link);
    return cell;
  }

  async function refresh() {
    const holdings = holdingsOf(store.account);
    const key = holdings.map(holdingLabel).join(",");
    if (key === shownKey) return;
    shownKey = key;
    const current = ++version;
    if (holdings.length < 2) {
      showEmpty(
        holdings.length === 0
          ? "No positions yet. Once you hold 2 or more stocks, this shows whether they're really the same bet."
          : `You hold only ${holdings[0].symbol}. Hold 2 or more stocks to see how they move together.`,
      );
      return;
    }
    showEmpty("Comparing daily moves…");
    const loaded = await Promise.all(
      holdings.map(
        async (holding) =>
          [holding.symbol, await loadMoves(holding.symbol)] as const,
      ),
    );
    if (current !== version) return;
    const moves = new Map(
      loaded.filter(
        (entry): entry is [string, Map<number, number>] => entry[1] !== null,
      ),
    );
    if (moves.size < 2) {
      shownKey = null;
      showEmpty(
        "Couldn't load price history for your stocks. Try again in a minute.",
      );
      return;
    }
    const report = correlationReport(holdings, moves);
    summary.replaceChildren(
      ...correlationSentences(report, sectorOf).map((text) => {
        const line = document.createElement("p");
        line.textContent = text;
        return line;
      }),
    );

    const head = document.createElement("tr");
    head.append(document.createElement("th"));
    head.append(
      ...report.holdings.map((h) => headerCell(holdingLabel(h), h.symbol)),
    );
    const rows = report.holdings.map((row, i) => {
      const tr = document.createElement("tr");
      const label = headerCell(holdingLabel(row), row.symbol);
      label.scope = "row";
      tr.append(label);
      report.holdings.forEach((column, j) => {
        const td = document.createElement("td");
        const value = report.matrix[i][j];
        if (i === j) {
          td.className = "self";
          td.textContent = "—";
        } else if (value === null) {
          td.className = "muted";
          td.textContent = "?";
          td.title = "Not enough shared trading days to compare";
        } else {
          // Color by whether the two positions win and lose together.
          const together = value * row.direction * column.direction;
          td.textContent = value.toFixed(2);
          td.className =
            together >= STRONG
              ? "same-bet"
              : together <= -STRONG
                ? "hedge"
                : "";
          td.style.setProperty("--strength", String(Math.abs(together)));
          td.title = `${row.symbol} and ${column.symbol}: ${value.toFixed(2)} (1 = always move together, 0 = unrelated, −1 = always opposite)`;
        }
        tr.append(td);
      });
      return tr;
    });
    grid.replaceChildren(head, ...rows);
    grid.hidden = false;
    colorKey.hidden = false;
    empty.hidden = true;
  }

  return {
    refresh: () => void refresh(),
    /** Forget what's shown, so the next refresh redraws (when Home opens). */
    reset() {
      shownKey = null;
    },
  };
}
