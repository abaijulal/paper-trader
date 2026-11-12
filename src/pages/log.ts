import { cell, element, type Page, setSigned, tradeTimeFormat } from "../dom";
import { direction, formatMoney, formatSignedMoney } from "../format";
import {
  filterTrades,
  type Trade,
  type TradeFilter,
  sideLabel,
  tradeLabel,
  tradeTotal,
} from "../portfolio";
import { onStoreChange, resetAccount, store } from "../store";
import { createTradeReview } from "../tradeReview";

const TRIGGER_LABELS: Record<string, string> = {
  stop: "Stop loss hit",
  target: "Take profit hit",
  limit: "Limit filled",
};

export function createLogPage(): Page {
  const symbolSelect = element<HTMLSelectElement>("log-symbol");
  const sideSelect = element<HTMLSelectElement>("log-side");
  let visible = false;
  const review = createTradeReview();

  function renderSymbolOptions() {
    const symbols = [
      ...new Set(store.account.trades.map((trade) => trade.symbol)),
    ].sort();
    const chosen = symbols.includes(symbolSelect.value)
      ? symbolSelect.value
      : "all";
    symbolSelect.replaceChildren(
      new Option("All symbols", "all"),
      ...symbols.map((symbol) => new Option(symbol, symbol)),
    );
    symbolSelect.value = chosen;
  }

  function render() {
    if (!visible) return;
    renderSymbolOptions();
    const trades = filterTrades(store.account.trades, {
      symbol: symbolSelect.value,
      side: sideSelect.value as TradeFilter["side"],
    });
    const total = (side: Trade["side"]) =>
      trades
        .filter((trade) => trade.side === side)
        .reduce((sum, trade) => sum + tradeTotal(trade), 0);
    const realized = trades.reduce(
      (sum, trade) => sum + (trade.realizedPnl ?? 0),
      0,
    );

    element("log-count").textContent = String(trades.length);
    element("log-bought").textContent = formatMoney(total("buy"));
    element("log-sold").textContent = formatMoney(total("sell"));
    setSigned("log-realized", realized, formatSignedMoney(realized));

    element("log-rows").replaceChildren(
      ...trades.map((trade) => {
        const row = document.createElement("tr");
        row.append(
          cell(tradeTimeFormat.format(trade.time)),
          cell(sideLabel(trade), trade.side === "buy" ? "up" : "down"),
          cell(
            [
              tradeLabel(trade),
              trade.note ?? TRIGGER_LABELS[trade.trigger ?? ""],
            ]
              .filter(Boolean)
              .join(" · "),
            "symbol",
          ),
          cell(
            trade.contract
              ? `${trade.quantity} contract${trade.quantity === 1 ? "" : "s"}`
              : String(trade.quantity),
          ),
          cell(formatMoney(trade.price)),
          cell(formatMoney(tradeTotal(trade))),
          trade.realizedPnl === undefined
            ? cell("—", "muted")
            : cell(
                formatSignedMoney(trade.realizedPnl),
                direction(trade.realizedPnl),
              ),
        );
        row.append(
          cell(
            [
              trade.setup,
              trade.mood &&
                `Felt ${trade.mood === trade.mood.toUpperCase() ? trade.mood : trade.mood.toLowerCase()}`,
              trade.checklist && `Checklist ${trade.checklist.length}/4`,
              trade.reason && `“${trade.reason}”`,
            ]
              .filter(Boolean)
              .join(" · ") || "—",
            trade.setup || trade.reason || trade.mood ? "trade-why" : "muted",
          ),
        );
        const action = document.createElement("td");
        // Closing stock trades can be compared with other exits.
        if (trade.realizedPnl !== undefined && !trade.contract) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "text-link";
          button.textContent = "What if?";
          // Beginner mode shows it from level 3 (see unlocks.ts).
          button.dataset.unlock = "3";
          button.setAttribute(
            "aria-label",
            `What if: review the ${trade.symbol} trade closed ${tradeTimeFormat.format(trade.time)}`,
          );
          button.addEventListener("click", () => void review.open(trade));
          action.append(button);
        }
        row.append(action);
        return row;
      }),
    );
    const empty = element("log-empty");
    empty.hidden = trades.length > 0;
    empty.textContent =
      store.account.trades.length === 0
        ? "No trades yet. Buy or sell on the Trade page and every order shows up here."
        : "No trades match these filters.";
  }

  symbolSelect.addEventListener("change", render);
  sideSelect.addEventListener("change", render);

  // Reset needs a second click, so one stray click can't wipe the account.
  let resetArmed = false;
  const resetButton = element("reset-button");
  const resetStatus = element("reset-status");
  resetButton.addEventListener("click", () => {
    if (!resetArmed) {
      resetArmed = true;
      resetButton.textContent = "Click again to erase everything";
      setTimeout(() => {
        resetArmed = false;
        resetButton.textContent = "Reset to $100,000";
      }, 4000);
      return;
    }
    resetArmed = false;
    resetButton.textContent = "Reset to $100,000";
    resetAccount();
    resetStatus.textContent = "Account reset to $100,000.";
  });

  onStoreChange(render);

  return {
    show() {
      visible = true;
      resetStatus.textContent = "";
      render();
    },
    hide() {
      visible = false;
    },
  };
}
