import { cell, element, setSigned } from "./dom";
import { direction, formatSignedMoney } from "./format";
import {
  loadReplayHistory,
  practiceStats,
  type ReplayRecord,
  saveReplayHistory,
} from "./replayHistory";
import { closedTrades, tradeStats } from "./tradeStats";
import { store } from "./store";

const playedFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
/** The replayed day is a plain date, so read it as UTC to keep the same day everywhere. */
const dayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});

const percent = (fraction: number | null) =>
  fraction === null ? "—" : `${Math.round(fraction * 100)}%`;

/** The Replays view on Analysis: every saved bar-replay session and how practice compares with live trades. */
export function createReplayHistoryPanel() {
  /** Clearing needs a second click, like resetting the account. */
  let clearArmed = false;
  const clearButton = element("replays-clear");

  function row(record: ReplayRecord): HTMLTableRowElement {
    const line = document.createElement("tr");
    line.append(
      cell(playedFormat.format(record.playedAt)),
      cell(record.symbol, "symbol"),
      cell(
        `${dayFormat.format(new Date(`${record.date}T00:00:00Z`))} · ${record.timeframe} candles`,
      ),
      cell(String(record.trades.length)),
      cell(record.closed === 0 ? "—" : `${record.wins} of ${record.closed}`),
      cell(formatSignedMoney(record.pnl), direction(record.pnl)),
      cell(
        record.finished ? "Played to the close" : "Left early",
        record.finished ? "" : "muted",
      ),
    );
    return line;
  }

  function render() {
    const records = loadReplayHistory(localStorage);
    const stats = practiceStats(records);
    element("replays-empty").hidden = records.length > 0;
    element("replays-body").hidden = records.length === 0;
    if (records.length === 0) return;

    element("replays-sessions").textContent =
      `${stats.sessions} (${stats.profitable} profitable)`;
    setSigned("replays-pnl", stats.totalPnl, formatSignedMoney(stats.totalPnl));
    element("replays-win-rate").textContent =
      stats.closed === 0
        ? "—"
        : `${percent(stats.winRate)} (${stats.wins} of ${stats.closed})`;
    const money = (value: number | null) =>
      value === null ? "—" : formatSignedMoney(value);
    element("replays-average").textContent =
      `${money(stats.averageWin)} / ${money(stats.averageLoss)}`;

    const live = tradeStats(closedTrades(store.account.trades));
    element("replays-compare").textContent =
      stats.closed === 0
        ? "Close a trade inside a replay to compare your practice win rate with your live one."
        : live.closed === 0
          ? `In replays you win ${percent(stats.winRate)} of closed trades. Close a live trade to compare.`
          : `In replays you win ${percent(stats.winRate)} of closed trades; live, ${percent(live.winRate)} (${live.wins} of ${live.closed}). ` +
            ((stats.winRate ?? 0) > (live.winRate ?? 0) + 0.1
              ? "Practice is going better than live: look at what you do differently when the prices are live."
              : (live.winRate ?? 0) > (stats.winRate ?? 0) + 0.1
                ? "Live is going better than practice: replays may be where you try riskier ideas."
                : "The two are close, so practice is a fair preview of your live trading.");
    element("replays-rows").replaceChildren(...records.map(row));
  }

  clearButton.addEventListener("click", () => {
    if (!clearArmed) {
      clearArmed = true;
      clearButton.textContent = "Click again to erase replay history";
      setTimeout(() => {
        clearArmed = false;
        clearButton.textContent = "Clear replay history";
      }, 4000);
      return;
    }
    clearArmed = false;
    clearButton.textContent = "Clear replay history";
    saveReplayHistory(localStorage, []);
    render();
  });

  return { render };
}
