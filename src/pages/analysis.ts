import { accountStorageKey } from "../accounts";
import { cell, element, type Page, setSigned } from "../dom";
import { direction, formatPercent, formatSignedMoney } from "../format";
import { analyzeTrades, type TradeAnalysis } from "../marketApi";
import { mistakeName, mistakeReport } from "../mistakes";
import { contractLabel } from "../portfolio";
import {
  BAR_MAX,
  BAR_MIN,
  RATING_STARTS,
  type SharpeRating,
  sharpeReport,
} from "../sharpe";
import { afterLossResults, type GroupResult } from "../revengeGuard";
import { createBotPanel } from "../botPanel";
import { createCalendarPanel } from "../calendarPanel";
import { createMonthlyReportPanel } from "../monthlyReportPanel";
import { createReplayHistoryPanel } from "../replayHistoryPanel";
import { createRiskPanel } from "../riskPanel";
import { renderTimeGrid } from "../timeGridCard";
import { reportCard, shiftWeek, weekStartOf } from "../reportCard";
import { accounts, onStoreChange, store } from "../store";
import {
  type ClosedTrade,
  closedTrades,
  formatDuration,
  journalEntries,
  stopShareText,
  type TradeGroup,
  tradeStats,
} from "../tradeStats";

/** The AI coach's last answer, kept per paper account. */
const ANALYSIS_KEY = accountStorageKey("paper-analysis-v1", accounts.active);
const MIN_TRADES_FOR_AI = 3;

interface SavedAnalysis {
  analysis: TradeAnalysis;
  /** Milliseconds since 1970. */
  time: number;
  closedCount: number;
}

function loadSaved(): SavedAnalysis | null {
  try {
    return JSON.parse(localStorage.getItem(ANALYSIS_KEY) ?? "null");
  } catch {
    return null;
  }
}

const newYorkTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** A compact version of each closed trade for the AI, with times in market hours. */
function forAi(trade: ClosedTrade) {
  return {
    label: trade.label,
    kind: trade.kind,
    quantity: trade.quantity,
    entryPrice: Number(trade.entryPrice.toFixed(2)),
    exitPrice: trade.exitPrice,
    pnl: Number(trade.pnl.toFixed(2)),
    returnPercent: Number((trade.returnFraction * 100).toFixed(1)),
    openedNewYorkTime: newYorkTime.format(trade.openedAt),
    held: formatDuration(trade.holdMinutes),
    exit: trade.exit,
    hadStopLoss: trade.hadStop,
    ...(trade.setup ? { setup: trade.setup } : {}),
    ...(trade.entryReason ? { whyTheyBought: trade.entryReason } : {}),
    ...(trade.note ? { note: trade.note } : {}),
    ...(trade.journal ? { noteTheyWroteAfterwards: trade.journal } : {}),
    ...(trade.mistakes?.length
      ? { mistakesTheyTicked: trade.mistakes.map(mistakeName) }
      : {}),
  };
}

function openPositionsForAi() {
  const { account, prices } = store;
  return [
    ...Object.values(account.positions).map((position) => ({
      label: position.symbol,
      quantity: position.quantity,
      averageCost: Number(position.averageCost.toFixed(2)),
      currentPrice: prices[position.symbol] ?? null,
    })),
    ...Object.values(account.options).map((position) => ({
      label: contractLabel(position.underlying, position),
      contracts: position.quantity,
      [position.quantity > 0 ? "premiumPaid" : "premiumReceived"]:
        position.averageCost,
      currentMark: prices[position.contractSymbol] ?? null,
    })),
  ];
}

function timeAgo(time: number): string {
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return new Date(time).toLocaleDateString();
}

function listItems(id: string, items: HTMLLIElement[]) {
  element(id).replaceChildren(...items);
}

function item(title: string, detail: string, className = ""): HTMLLIElement {
  const li = document.createElement("li");
  if (className) li.className = className;
  const strong = document.createElement("strong");
  strong.textContent = title;
  const span = document.createElement("span");
  span.textContent = detail;
  li.append(strong, span);
  return li;
}

const RATING_CLASSES: Record<SharpeRating, string> = {
  Losing: "down",
  Weak: "warn",
  Decent: "up",
  Strong: "up",
};

/** Draws the colored bands and their labels, sized to each rating's range. */
function drawSharpeBands() {
  const bar = element("sharpe-bar");
  const scale = element("sharpe-scale");
  RATING_STARTS.forEach((band, index) => {
    const end = RATING_STARTS[index + 1]?.from ?? BAR_MAX;
    const width = `${((end - band.from) / (BAR_MAX - BAR_MIN)) * 100}%`;
    const color = document.createElement("span");
    color.className = `sharpe-band ${band.rating.toLowerCase()}`;
    color.style.width = width;
    bar.insertBefore(color, element("sharpe-marker"));
    const label = document.createElement("span");
    label.textContent = band.rating;
    label.style.width = width;
    scale.append(label);
  });
}

function renderSharpe(closed: ClosedTrade[]) {
  const report = sharpeReport(closed);
  const marker = element("sharpe-marker");
  const toggle = element<HTMLButtonElement>("sharpe-toggle");
  marker.hidden = report === null;
  toggle.disabled = report === null;
  if (!report) {
    toggle.setAttribute("aria-expanded", "false");
    element("sharpe-details").hidden = true;
    const needed = 2 - closed.length;
    element("sharpe-summary").textContent =
      `Close ${needed} more trade${needed === 1 ? "" : "s"} to see it`;
    return;
  }
  const ratingClass = RATING_CLASSES[report.rating];
  marker.style.left = `${report.position * 100}%`;
  element("sharpe-summary").textContent =
    `${report.value.toFixed(2)} · ${report.rating} · click for tips`;
  element("sharpe-value").textContent = report.value.toFixed(2);
  element("sharpe-value").className = `sharpe-value ${ratingClass}`;
  element("sharpe-rating").textContent =
    `${report.rating} (per trade, from ${closed.length} closed trades)`;
  listItems(
    "sharpe-tips",
    report.tips.map((tip) => {
      const li = document.createElement("li");
      li.textContent = tip;
      return li;
    }),
  );
}

export interface AnalysisPage extends Page {
  /** Opens the report card on a given week (its Monday, YYYY-MM-DD). */
  openReport(weekStart: string): void;
}

export function createAnalysisPage(): AnalysisPage {
  let visible = false;
  let view:
    "stats" | "report" | "bot" | "calendar" | "risk" | "replays" | "month" =
    "stats";
  const riskPanel = createRiskPanel();
  const replaysPanel = createReplayHistoryPanel();
  const monthPanel = createMonthlyReportPanel();
  const calendarPanel = createCalendarPanel();
  const botPanel = createBotPanel();
  let reportWeek = weekStartOf(Date.now());
  let analyzing = false;
  let saved = loadSaved();
  const status = element("ai-status");
  const button = element<HTMLButtonElement>("analyze-button");

  function renderGroups(id: string, groups: TradeGroup[]) {
    element(id).replaceChildren(
      ...groups.map((group) => {
        const row = document.createElement("tr");
        row.append(
          cell(group.name, "symbol"),
          cell(
            `${group.trades} trade${group.trades === 1 ? "" : "s"}`,
            "muted",
          ),
          cell(`${Math.round(group.winRate * 100)}% won`, "muted"),
          cell(formatSignedMoney(group.pnl), direction(group.pnl)),
        );
        return row;
      }),
    );
  }

  function renderMistakes(closed: ClosedTrade[]) {
    const report = mistakeReport(closed);
    element("mistakes-empty").hidden = report.rows.length > 0;
    element("mistakes-table").hidden = report.rows.length === 0;
    element("mistakes-rows").replaceChildren(
      ...report.rows.map((row) => {
        const line = document.createElement("tr");
        line.append(
          cell(row.name),
          cell(String(row.trades)),
          cell(formatSignedMoney(row.pnl), direction(row.pnl)),
          cell(formatSignedMoney(row.pnl / row.trades), direction(row.pnl)),
        );
        return line;
      }),
    );
    const { clean, withMistakes } = report;
    const average = (value: number | null) =>
      value === null ? "—" : formatSignedMoney(value);
    const costliest = report.rows[0];
    element("mistakes-summary").textContent =
      report.rows.length === 0
        ? ""
        : (costliest.pnl < 0
            ? `Costliest: ${costliest.name.toLowerCase()}, ${formatSignedMoney(costliest.pnl)} over ${costliest.trades} trade${costliest.trades === 1 ? "" : "s"}. `
            : "") +
          (clean.trades > 0
            ? `Reviewed trades with no mistake averaged ${average(clean.average)}; with a mistake, ${average(withMistakes.average)}.`
            : `Trades with a mistake averaged ${average(withMistakes.average)}. Review a trade that went to plan, tick nothing, and it shows up here for comparison.`);
  }

  function renderStats(closed: ClosedTrade[]) {
    const stats = tradeStats(closed);
    element("analysis-empty").hidden = closed.length > 0;
    element("analysis-body").hidden = closed.length === 0;
    if (closed.length === 0) return;

    renderSharpe(closed);
    element("stat-closed").textContent = `${stats.closed} (${stats.wins} won)`;
    element("stat-win-rate").textContent =
      stats.winRate === null ? "—" : `${Math.round(stats.winRate * 100)}%`;
    setSigned("stat-pnl", stats.totalPnl, formatSignedMoney(stats.totalPnl));
    element("stat-profit-factor").textContent =
      stats.profitFactor === null
        ? stats.wins > 0
          ? "No losses yet"
          : "—"
        : stats.profitFactor.toFixed(2);
    element("stat-average-win").textContent =
      stats.averageWin === null ? "—" : formatSignedMoney(stats.averageWin);
    element("stat-average-win").className = "up";
    element("stat-average-loss").textContent =
      stats.averageLoss === null ? "—" : formatSignedMoney(stats.averageLoss);
    element("stat-average-loss").className = "down";
    const hold = (minutes: number | null) =>
      minutes === null ? "—" : formatDuration(minutes);
    element("stat-hold").textContent =
      `${hold(stats.averageHoldWinMinutes)} / ${hold(stats.averageHoldLossMinutes)}`;
    element("stat-day-trades").textContent =
      stats.dayTradeShare === null
        ? "—"
        : `${Math.round(stats.dayTradeShare * 100)}%`;
    element("stat-best-worst").textContent =
      stats.best && stats.worst && stats.closed > 1
        ? `Best: ${stats.best.label} ${formatSignedMoney(stats.best.pnl)} (${formatPercent(stats.best.returnFraction)}). Worst: ${stats.worst.label} ${formatSignedMoney(stats.worst.pnl)} (${formatPercent(stats.worst.returnFraction)}).`
        : "";

    renderGroups("by-kind", stats.byKind);
    renderGroups("by-symbol", stats.bySymbol);
    renderGroups("by-time", stats.byTimeOfDay);
    renderGroups("by-setup", stats.bySetup);
    renderGroups("by-mood", stats.byMood);
    renderGroups("by-checklist", stats.byChecklist);
    renderTimeGrid(closed);
    element("mood-tip").hidden = closed.some((trade) => trade.mood);
    element("checklist-tip").hidden = !closed.some(
      (trade) => trade.checklistScore !== undefined,
    );
    element("setup-tip").hidden = closed.some((trade) => trade.setup);

    element("stat-stop-share").textContent = stopShareText(closed);
    element("stat-exits").textContent =
      `${stats.exits.stop} / ${stats.exits.target} / ${stats.exits["by hand"]}`;
    const loss = (value: number | null) =>
      value === null ? "—" : formatSignedMoney(value);
    element("stat-stop-losses").textContent =
      `${loss(stats.averageLossWithStop)} / ${loss(stats.averageLossWithoutStop)}`;
    const topSetup = stats.bySetup
      .filter((group) => group.name !== "No setup tagged")
      .sort((a, b) => b.trades - a.trades)[0];
    element("stat-top-setup").textContent = topSetup
      ? `${topSetup.name} (${topSetup.trades})`
      : "—";
    const notes = journalEntries(closed);
    element("journal-empty").hidden = notes.length > 0;
    listItems(
      "journal-list",
      notes.map((trade) =>
        item(
          `${trade.label} ${formatSignedMoney(trade.pnl)} · ${newYorkTime.format(trade.closedAt)}`,
          [trade.mistakes?.map(mistakeName).join(", "), trade.journal]
            .filter(Boolean)
            .join(" · "),
          direction(trade.pnl),
        ),
      ),
    );
    renderMistakes(closed);
    const { afterLoss, others } = afterLossResults(
      closed.filter(
        (trade) => trade.kind === "stock" || trade.kind === "short",
      ),
    );
    const won = (group: GroupResult) =>
      `${Math.round((group.winRate ?? 0) * 100)}% won (${group.trades} trade${group.trades === 1 ? "" : "s"})`;
    element("stat-after-loss").textContent =
      afterLoss.trades === 0
        ? "No stock trades opened within 15 minutes of a loss so far."
        : `Stock trades opened within 15 minutes of a loss: ${won(afterLoss)}` +
          (others.trades > 0 ? `, vs ${won(others)} at other times.` : ".");
  }

  function renderAi(closedCount: number) {
    const enough = closedCount >= MIN_TRADES_FOR_AI;
    button.disabled = analyzing || !enough;
    button.textContent = analyzing
      ? "Analyzing…"
      : saved
        ? "Analyze again"
        : "Analyze my trades";
    if (!analyzing && !status.classList.contains("error")) {
      const needed = MIN_TRADES_FOR_AI - closedCount;
      status.textContent = enough
        ? ""
        : `Close ${needed} more trade${needed === 1 ? "" : "s"} to unlock the AI coach.`;
    }

    element("ai-result").hidden = saved === null;
    if (!saved) return;
    const { analysis } = saved;
    element("ai-summary").textContent = analysis.summary;
    listItems(
      "ai-strategies",
      analysis.strategies.map((strategy) =>
        item(strategy.name, strategy.evidence),
      ),
    );
    listItems(
      "ai-patterns",
      analysis.patterns.map((pattern) =>
        item(pattern.finding, pattern.evidence, `effect-${pattern.effect}`),
      ),
    );
    listItems(
      "ai-try-next",
      analysis.tryNext.map((tip) => {
        const li = document.createElement("li");
        li.textContent = tip;
        return li;
      }),
    );
    const newTrades = closedCount - saved.closedCount;
    element("ai-meta").textContent =
      `Analyzed ${timeAgo(saved.time)} from ${saved.closedCount} closed trades.` +
      (newTrades > 0
        ? ` You've closed ${newTrades} more since; analyze again to include them.`
        : "");
  }

  function renderReport() {
    const card = reportCard(store.account.trades, reportWeek);
    const thisWeek = weekStartOf(Date.now());
    const weekName = new Date(`${reportWeek}T12:00:00Z`).toLocaleDateString(
      undefined,
      { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" },
    );
    element("report-week").textContent =
      reportWeek === thisWeek
        ? `This week (from ${weekName})`
        : `Week of ${weekName}`;
    element<HTMLButtonElement>("report-next").disabled = reportWeek >= thisWeek;
    const overall = element("report-overall");
    overall.className = `report-overall grade-${card.overall ?? "none"}`;
    overall.textContent = card.overall ?? "—";
    overall.setAttribute(
      "aria-label",
      card.overall ? `Overall grade ${card.overall}` : "No grade this week",
    );
    element("report-trades").textContent = String(card.trades);
    setSigned("report-pnl", card.pnl, formatSignedMoney(card.pnl));
    element("report-win-rate").textContent =
      card.winRate === null ? "—" : `${Math.round(card.winRate * 100)}%`;
    element("report-grades").replaceChildren(
      ...card.grades.map((grade) => {
        const box = document.createElement("article");
        box.className = "card report-grade";
        const letter = document.createElement("span");
        letter.className = `report-letter grade-${grade.letter ?? "none"}`;
        letter.textContent = grade.letter ?? "—";
        const text = document.createElement("div");
        const habit = document.createElement("h3");
        habit.textContent = grade.habit;
        const detail = document.createElement("p");
        detail.textContent = grade.detail;
        text.append(habit, detail);
        box.append(letter, text);
        return box;
      }),
    );
    const focus = element("report-focus");
    focus.textContent =
      card.trades === 0
        ? reportWeek === thisWeek
          ? "No trades this week yet. Make a few, and your grades show up here."
          : "No trades that week."
        : card.focus
          ? `Work on next: ${card.focus}`
          : "Straight A's on everything graded. Keep the same habits next week.";
  }

  function render() {
    if (!visible) return;
    const report = view === "report";
    element("analysis-tab-stats").setAttribute(
      "aria-pressed",
      String(view === "stats"),
    );
    element("analysis-tab-report").setAttribute("aria-pressed", String(report));
    element("analysis-tab-bot").setAttribute(
      "aria-pressed",
      String(view === "bot"),
    );
    element("report-view").hidden = !report;
    element("analysis-tab-calendar").setAttribute(
      "aria-pressed",
      String(view === "calendar"),
    );
    element("bot-view").hidden = view !== "bot";
    element("calendar-view").hidden = view !== "calendar";
    element("analysis-tab-risk").setAttribute(
      "aria-pressed",
      String(view === "risk"),
    );
    element("risk-view").hidden = view !== "risk";
    element("analysis-tab-replays").setAttribute(
      "aria-pressed",
      String(view === "replays"),
    );
    element("replays-view").hidden = view !== "replays";
    element("analysis-tab-month").setAttribute(
      "aria-pressed",
      String(view === "month"),
    );
    element("month-view").hidden = view !== "month";
    if (view === "month") {
      element("analysis-empty").hidden = true;
      element("analysis-body").hidden = true;
      monthPanel.render();
      return;
    }
    if (view === "replays") {
      element("analysis-empty").hidden = true;
      element("analysis-body").hidden = true;
      replaysPanel.render();
      return;
    }
    if (view === "risk") {
      element("analysis-empty").hidden = true;
      element("analysis-body").hidden = true;
      return;
    }
    const closed = closedTrades(store.account.trades);
    if (view === "calendar") {
      element("analysis-empty").hidden = true;
      element("analysis-body").hidden = true;
      calendarPanel.render();
      return;
    }
    if (view === "bot") {
      element("analysis-empty").hidden = true;
      element("analysis-body").hidden = true;
      return;
    }
    if (report) {
      element("analysis-empty").hidden = true;
      element("analysis-body").hidden = true;
      renderReport();
      return;
    }
    renderStats(closed);
    renderAi(closed.length);
  }

  async function analyze() {
    const closed = closedTrades(store.account.trades);
    analyzing = true;
    status.className = "status";
    status.textContent = "Reading your trades…";
    render();
    try {
      const { best: _best, worst: _worst, ...stats } = tradeStats(closed);
      const analysis = await analyzeTrades({
        stats,
        closedTrades: closed.map(forAi),
        openPositions: openPositionsForAi(),
      });
      saved = { analysis, time: Date.now(), closedCount: closed.length };
      localStorage.setItem(ANALYSIS_KEY, JSON.stringify(saved));
      status.textContent = "";
    } catch (error) {
      status.textContent = (error as Error).message;
      status.className = "status error";
    } finally {
      analyzing = false;
      render();
    }
  }

  button.addEventListener("click", () => void analyze());
  drawSharpeBands();
  const sharpeToggle = element("sharpe-toggle");
  sharpeToggle.addEventListener("click", () => {
    const open = sharpeToggle.getAttribute("aria-expanded") !== "true";
    sharpeToggle.setAttribute("aria-expanded", String(open));
    element("sharpe-details").hidden = !open;
  });
  element("analysis-tab-stats").addEventListener("click", () => {
    view = "stats";
    render();
  });
  element("analysis-tab-report").addEventListener("click", () => {
    view = "report";
    reportWeek = weekStartOf(Date.now());
    render();
  });
  element("analysis-tab-risk").addEventListener("click", () => {
    view = "risk";
    render();
    void riskPanel.show();
  });
  element("analysis-tab-month").addEventListener("click", () => {
    view = "month";
    render();
  });
  element("analysis-tab-replays").addEventListener("click", () => {
    view = "replays";
    render();
  });
  element("analysis-tab-calendar").addEventListener("click", () => {
    view = "calendar";
    render();
  });
  element("analysis-tab-bot").addEventListener("click", () => {
    view = "bot";
    render();
    void botPanel.render();
  });
  element("report-prev").addEventListener("click", () => {
    reportWeek = shiftWeek(reportWeek, -1);
    render();
  });
  element("report-next").addEventListener("click", () => {
    reportWeek = shiftWeek(reportWeek, 1);
    render();
  });
  onStoreChange(render);

  return {
    show() {
      visible = true;
      // A reset clears the trades; drop an analysis of trades that no longer exist.
      if (saved && store.account.trades.length === 0) {
        saved = null;
        localStorage.removeItem(ANALYSIS_KEY);
      }
      render();
    },
    hide() {
      visible = false;
    },
    openReport(weekStart: string) {
      view = "report";
      reportWeek = weekStart;
      render();
    },
  };
}
