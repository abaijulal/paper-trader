import { cell, element } from "./dom";
import {
  daysUntil,
  loadEarnings,
  relativeDay,
  UPCOMING_DAYS,
  whenText,
} from "./earnings";
import { historySentence, usualText } from "./earningsHistory";
import { loadEarningsMoves, loadExpectedMove } from "./expectedMoveLoader";
import { store } from "./store";
import { watchlist } from "./watchlist";

/**
 * The Earnings coming up card on Home: stocks you hold or watch that report
 * in the next two weeks, soonest first. Call `refresh` when Home opens.
 */
export function createEarningsCard(openSymbol: (symbol: string) => void) {
  const rows = element("earnings-rows");
  const empty = element("earnings-empty");
  let version = 0;

  async function refresh() {
    const current = ++version;
    const held = Object.keys(store.account.positions);
    const symbols = [...new Set([...held, ...watchlist.symbols])];
    if (symbols.length === 0) {
      rows.replaceChildren();
      empty.hidden = false;
      empty.textContent =
        "Add stocks to your watchlist on Trade to see when they report.";
      return;
    }
    const found = await loadEarnings(symbols);
    if (current !== version) return;
    const now = Date.now();
    const upcoming = [...found.values()]
      .map((date) => ({ date, days: daysUntil(date, now) }))
      .filter(({ days }) => days >= 0 && days <= UPCOMING_DAYS)
      .sort((a, b) => a.date.time - b.date.time);
    rows.replaceChildren(
      ...upcoming.map(({ date, days }) => {
        const row = document.createElement("tr");
        const link = document.createElement("a");
        link.href = "#trade";
        link.textContent = date.symbol;
        link.className = "symbol-link";
        link.addEventListener("click", (event) => {
          event.preventDefault();
          openSymbol(date.symbol);
        });
        const symbol = document.createElement("td");
        symbol.className = "symbol";
        symbol.append(link);
        // Filled in once the option chain loads.
        const move = cell("…", "muted");
        move.title =
          "The move options price in through the report: the at-the-money call plus put for the first expiration after it";
        void Promise.all([
          loadExpectedMove(date.symbol, date.time),
          loadEarningsMoves(date.symbol),
        ]).then(([found, history]) => {
          if (current !== version) return;
          move.textContent = [
            found ? `±${(found.fraction * 100).toFixed(1)}% expected` : "",
            history ? usualText(history) : "",
          ]
            .filter(Boolean)
            .join(" · ");
          if (history) {
            move.title = historySentence(history, found?.fraction);
          }
        });
        row.append(
          symbol,
          cell(whenText(date)),
          cell(relativeDay(days), days <= 1 ? "warn" : "muted"),
          move,
          cell(held.includes(date.symbol) ? "● You own it" : "", "warn"),
        );
        return row;
      }),
    );
    empty.hidden = upcoming.length > 0;
    empty.textContent =
      found.size === 0 && symbols.length > 0
        ? "No earnings dates for your stocks right now (funds like SPY don't report earnings)."
        : `None of your ${symbols.length} stocks report in the next 2 weeks.`;
  }

  return { refresh: () => void refresh() };
}
