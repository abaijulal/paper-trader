import {
  cell,
  element,
  type Page,
  setSigned,
  showToast,
  tradeTimeFormat,
} from "../dom";
import { direction, formatMoney, formatSignedMoney } from "../format";
import {
  filterTrades,
  JOURNAL_MAX,
  setTradeJournal,
  type Trade,
  type TradeFilter,
  sideLabel,
  tradeLabel,
  tradeTotal,
} from "../portfolio";
import { closedTradesCsv, exportFileName, tradesCsv } from "../csvExport";
import { closingSetups, matchesReview, setupsUsed } from "../logFilters";
import { MISTAKES, mistakeName } from "../mistakes";
import { onStoreChange, resetAccount, setAccount, store } from "../store";
import { createTradeReview } from "../tradeReview";
import { closedTrades } from "../tradeStats";

/** Hands the browser a text file to save. The byte-order mark tells Excel it's UTF-8. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Give the download a moment to start before letting go of the file.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const TRIGGER_LABELS: Record<string, string> = {
  stop: "Stop loss hit",
  target: "Take profit hit",
  limit: "Limit filled",
};

export function createLogPage(): Page {
  const symbolSelect = element<HTMLSelectElement>("log-symbol");
  const sideSelect = element<HTMLSelectElement>("log-side");
  const setupSelect = element<HTMLSelectElement>("log-setup");
  const mistakeSelect = element<HTMLSelectElement>("log-mistake");
  mistakeSelect.append(
    new Option("All trades", "all"),
    new Option("Any mistake", "any"),
    ...MISTAKES.map((mistake) => new Option(mistake.name, mistake.id)),
  );
  let visible = false;
  const review = createTradeReview();
  /** The trade whose note is being written; the table holds still meanwhile. */
  let editingId: string | null = null;

  /** A full-width row under a trade: its review, or the boxes to write one. */
  function noteRow(trade: Trade): HTMLTableRowElement {
    const row = document.createElement("tr");
    row.className = "journal-row";
    const box = document.createElement("td");
    box.colSpan = 9;
    row.append(box);
    if (editingId !== trade.id) {
      if (trade.mistakes?.length) {
        const tags = document.createElement("span");
        tags.className = "mistake-tags";
        tags.append(
          ...trade.mistakes.map((id) => {
            const tag = document.createElement("span");
            tag.className = "mistake-tag";
            tag.textContent = mistakeName(id);
            return tag;
          }),
        );
        box.append(tags);
      }
      if (trade.journal) {
        const label = document.createElement("strong");
        label.textContent = "Note: ";
        box.append(label, trade.journal);
      }
      return row;
    }
    const inputId = `journal-${trade.id}`;
    const label = document.createElement("label");
    label.className = "field-label";
    label.htmlFor = inputId;
    label.textContent = `Your note on this ${tradeLabel(trade)} trade: what would you do the same or differently?`;
    const input = document.createElement("textarea");
    input.id = inputId;
    input.className = "journal-input";
    input.rows = 2;
    input.maxLength = JOURNAL_MAX;
    input.value = trade.journal ?? "";

    const picks = document.createElement("fieldset");
    picks.className = "mistake-picks";
    const legend = document.createElement("legend");
    legend.textContent = "Any mistakes? Tick all that apply (none is fine).";
    picks.append(legend);
    const boxes = MISTAKES.map((mistake) => {
      const choice = document.createElement("label");
      const tick = document.createElement("input");
      tick.type = "checkbox";
      tick.value = mistake.id;
      tick.checked = trade.mistakes?.includes(mistake.id) ?? false;
      choice.append(tick, mistake.name);
      picks.append(choice);
      return tick;
    });

    const finish = (save: boolean) => {
      editingId = null;
      if (!save) {
        render();
        return;
      }
      const ticked = boxes.filter((tick) => tick.checked).map((t) => t.value);
      setAccount(setTradeJournal(store.account, trade.id, input.value, ticked));
      showToast(
        input.value.trim() || ticked.length > 0
          ? "Review saved."
          : "Review removed.",
        "up",
      );
    };
    const save = document.createElement("button");
    save.type = "button";
    save.className = "primary-button";
    save.textContent = "Save";
    save.addEventListener("click", () => finish(true));
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "ghost-button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => finish(false));
    const buttons = document.createElement("div");
    buttons.className = "journal-buttons";
    buttons.append(save, cancel);
    box.append(label, input, picks, buttons);
    return row;
  }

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

  /** The setups actually used, so the menu never offers one with no trades. */
  function renderSetupOptions() {
    const used = setupsUsed(store.account.trades);
    const kept =
      setupSelect.value === "none" || used.includes(setupSelect.value)
        ? setupSelect.value
        : "all";
    setupSelect.replaceChildren(
      new Option("All setups", "all"),
      ...used.map((setup) => new Option(setup, setup)),
      new Option("No setup tagged", "none"),
    );
    setupSelect.value = kept;
  }

  /** Redraws the table, except while a note is being typed (`force` redraws anyway). */
  function render(force = false) {
    if (!visible || (editingId !== null && !force)) return;
    renderSymbolOptions();
    renderSetupOptions();
    const setups = closingSetups(store.account.trades);
    const reviewFilter = {
      setup: setupSelect.value,
      mistake: mistakeSelect.value,
    };
    const trades = filterTrades(store.account.trades, {
      symbol: symbolSelect.value,
      side: sideSelect.value as TradeFilter["side"],
    }).filter((trade) => matchesReview(trade, reviewFilter, setups));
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
      ...trades.flatMap((trade) => {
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
        // Any closed trade can carry a note written afterwards.
        if (trade.realizedPnl !== undefined) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "text-link";
          const reviewed = Boolean(trade.journal || trade.mistakes?.length);
          button.textContent = reviewed ? "Edit review" : "Review";
          button.dataset.unlock = "3";
          button.setAttribute(
            "aria-label",
            `${button.textContent} on the ${tradeLabel(trade)} trade closed ${tradeTimeFormat.format(trade.time)}`,
          );
          button.addEventListener("click", () => {
            editingId = trade.id;
            render(true);
            document.getElementById(`journal-${trade.id}`)?.focus();
          });
          action.append(button);
        }
        row.append(action);
        return trade.journal || trade.mistakes?.length || editingId === trade.id
          ? [row, noteRow(trade)]
          : [row];
      }),
    );
    const empty = element("log-empty");
    empty.hidden = trades.length > 0;
    empty.textContent =
      store.account.trades.length === 0
        ? "No trades yet. Buy or sell on the Trade page and every order shows up here."
        : "No trades match these filters.";
  }

  function exportFile(kind: "trades" | "closed") {
    const exportStatus = element("export-status");
    const { trades } = store.account;
    const closed = closedTrades(trades);
    const count = kind === "trades" ? trades.length : closed.length;
    if (count === 0) {
      exportStatus.textContent =
        kind === "trades"
          ? "No trades to download yet."
          : "No closed trades to download yet. Sell or cover a position first.";
      exportStatus.className = "order-status";
      return;
    }
    download(
      exportFileName(
        kind === "trades" ? "trades" : "closed-trades",
        Date.now(),
      ),
      kind === "trades" ? tradesCsv(trades) : closedTradesCsv(closed),
    );
    exportStatus.textContent = `Downloaded ${count} ${kind === "trades" ? "trade" : "closed trade"}${count === 1 ? "" : "s"}. It opens in Excel, Numbers, or Google Sheets (File → Import).`;
    exportStatus.className = "order-status up";
  }

  element("export-trades").addEventListener("click", () =>
    exportFile("trades"),
  );
  element("export-closed").addEventListener("click", () =>
    exportFile("closed"),
  );
  symbolSelect.addEventListener("change", () => render(true));
  sideSelect.addEventListener("change", () => render(true));
  setupSelect.addEventListener("change", () => render(true));
  mistakeSelect.addEventListener("change", () => render(true));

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

  onStoreChange(() => render());

  return {
    show() {
      visible = true;
      editingId = null;
      resetStatus.textContent = "";
      element("export-status").textContent = "";
      render();
    },
    hide() {
      visible = false;
    },
  };
}
