import {
  findLoopholes,
  MAX_STRATEGIES,
  PERIODS,
  readPlan,
  runBacktest,
  scoreStrategy,
  type Loophole,
  type StockResult,
  summarize,
  type TestPeriod,
} from "../backtest";
import { cell, element, type Page } from "../dom";
import { direction, formatPercent } from "../format";
import { type Candle, fetchChart } from "../marketApi";

const DRAFT_KEY = "paper-strategies-v2";
const OLD_DRAFT_KEY = "paper-strategy-draft-v1";
const DEFAULT_STOCKS = "AAPL, MSFT, NVDA, TSLA, SPY";
const MAX_STOCKS = 10;
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

interface StrategyDraft {
  name: string;
  description: string;
}

interface Draft {
  strategies: StrategyDraft[];
  stocks: string;
  period: TestPeriod;
}

function loadDraft(): Draft {
  const fresh: Draft = {
    strategies: [{ name: "", description: "" }],
    stocks: DEFAULT_STOCKS,
    period: "1y",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    if (Array.isArray(saved?.strategies) && typeof saved.stocks === "string") {
      return {
        strategies: saved.strategies
          .filter(
            (item: StrategyDraft) =>
              typeof item?.name === "string" &&
              typeof item?.description === "string",
          )
          .slice(0, MAX_STRATEGIES),
        stocks: saved.stocks,
        period: saved.period in PERIODS ? saved.period : "1y",
      };
    }
    // Carry over the single strategy from the first version of this page.
    const old = JSON.parse(localStorage.getItem(OLD_DRAFT_KEY) ?? "null");
    if (typeof old?.description === "string") {
      fresh.strategies[0].description = old.description;
      fresh.stocks =
        typeof old.stocks === "string" ? old.stocks : DEFAULT_STOCKS;
    }
  } catch {
    // A broken draft just starts fresh.
  }
  return fresh;
}

function listItems(lines: string[], className: string): HTMLUListElement {
  const list = document.createElement("ul");
  list.className = className;
  list.append(
    ...lines.map((line) => {
      const item = document.createElement("li");
      item.textContent = line;
      return item;
    }),
  );
  return list;
}

/** A strategy that was tested, with its results on every stock. */
interface Tested {
  name: string;
  results: StockResult[];
  loopholes: Loophole[];
}

export function createStrategiesPage(): Page {
  const slots = element<HTMLOListElement>("strategy-slots");
  const addButton = element<HTMLButtonElement>("strategy-add");
  const stocks = element<HTMLInputElement>("strategy-stocks");
  const period = element<HTMLSelectElement>("strategy-period");
  const status = element("strategies-status");
  const runButton = element<HTMLButtonElement>("strategy-run");
  const draft = loadDraft();
  let tested: Tested[] = [];
  stocks.value = draft.stocks;
  period.value = draft.period;

  /** The name shown for a strategy, falling back to its number. */
  const displayName = (strategy: StrategyDraft, index: number) =>
    strategy.name.trim() || `Strategy ${index + 1}`;

  function saveDraft() {
    draft.stocks = stocks.value;
    draft.period = period.value as TestPeriod;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Without storage the draft just isn't remembered.
    }
  }

  function showStatus(text: string, tone = "") {
    status.textContent = text;
    status.className = `status ${tone}`;
  }

  function renderSlots() {
    slots.replaceChildren(
      ...draft.strategies.map((strategy, index) => {
        const item = document.createElement("li");
        item.className = "strategy-slot";

        const header = document.createElement("div");
        header.className = "strategy-slot-header";
        const name = document.createElement("input");
        name.value = strategy.name;
        name.placeholder = `Strategy ${index + 1} (name it, like "Monday")`;
        name.setAttribute("aria-label", `Name of strategy ${index + 1}`);
        name.maxLength = 40;
        name.addEventListener("input", () => {
          strategy.name = name.value;
          saveDraft();
        });
        header.append(name);
        if (draft.strategies.length > 1) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "icon-button";
          remove.textContent = "×";
          remove.setAttribute(
            "aria-label",
            `Remove ${displayName(strategy, index)}`,
          );
          remove.addEventListener("click", () => {
            draft.strategies.splice(index, 1);
            saveDraft();
            renderSlots();
          });
          header.append(remove);
        }

        const text = document.createElement("textarea");
        text.rows = 3;
        text.value = strategy.description;
        text.placeholder =
          "e.g. Buy when RSI drops below 30. Stop loss 5%, take profit 10%, and sell after 15 days if neither is hit.";
        text.setAttribute(
          "aria-label",
          `Description of ${displayName(strategy, index)}`,
        );
        text.addEventListener("input", () => {
          strategy.description = text.value;
          saveDraft();
        });

        const reading = document.createElement("div");
        reading.className = "strategy-reading";
        reading.id = `strategy-reading-${index}`;
        item.append(header, text, reading);
        return item;
      }),
    );
    const full = draft.strategies.length >= MAX_STRATEGIES;
    addButton.disabled = full;
    addButton.textContent = full
      ? `${MAX_STRATEGIES} strategies is the most at once`
      : "+ Add a strategy";
  }

  /** Shows how the app read one strategy, under its box. */
  function showReading(index: number, understood: string[], missing: string[]) {
    const reading = element(`strategy-reading-${index}`);
    const heading = document.createElement("strong");
    heading.textContent = "How the app read it";
    reading.replaceChildren(heading, listItems(understood, "strategy-list"));
    if (missing.length) {
      reading.append(listItems(missing, "strategy-list missing"));
    }
  }

  function showDetails(index: number) {
    const strategy = tested[index];
    element("loopholes-heading").textContent =
      `Loopholes and weak spots: ${strategy.name}`;
    element("by-stock-heading").textContent =
      `Results by stock: ${strategy.name}`;
    element("strategy-loopholes").replaceChildren(
      ...strategy.loopholes.map((loophole) => {
        const item = document.createElement("li");
        item.className = `loophole ${loophole.severity}`;
        item.textContent = loophole.text;
        return item;
      }),
    );
    element("strategy-results-table").replaceChildren(
      ...strategy.results.map((result) => {
        const row = document.createElement("tr");
        row.append(
          cell(result.symbol),
          cell(String(result.trades.length)),
          cell(
            result.winRate === null
              ? "—"
              : `${Math.round(result.winRate * 100)}%`,
          ),
          cell(
            formatPercent(result.totalReturn),
            direction(result.totalReturn),
          ),
          cell(formatPercent(result.buyAndHold), direction(result.buyAndHold)),
          cell(result.worstDrop ? formatPercent(-result.worstDrop) : "—"),
          cell(String(result.longestLosingStreak)),
        );
        return row;
      }),
    );
    element("strategy-compare-table")
      .querySelectorAll("tr")
      .forEach((row, rowIndex) =>
        row.classList.toggle("selected", rowIndex === index),
      );
  }

  function renderComparison() {
    element("strategy-compare-table").replaceChildren(
      ...tested.map((strategy, index) => {
        const score = scoreStrategy(strategy.results);
        const warnings = strategy.loopholes.filter(
          (loophole) => loophole.severity === "warning",
        ).length;
        const details = document.createElement("button");
        details.type = "button";
        details.className = "ghost-button";
        details.textContent = "Details";
        details.addEventListener("click", () => showDetails(index));
        const action = document.createElement("td");
        action.append(details);

        const row = document.createElement("tr");
        row.append(
          cell(strategy.name),
          cell(String(score.trades)),
          cell(
            score.winRate === null
              ? "—"
              : `${Math.round(score.winRate * 100)}%`,
          ),
          score.averageTrade === null
            ? cell("—")
            : cell(
                formatPercent(score.averageTrade),
                direction(score.averageTrade),
              ),
          cell(`${score.beatHold} of ${score.stocksTested}`),
          cell(score.worstDrop ? formatPercent(-score.worstDrop) : "—"),
          cell(String(warnings)),
          action,
        );
        return row;
      }),
    );
  }

  async function run() {
    saveDraft();
    element("strategy-output").hidden = true;
    const filled = draft.strategies
      .map((strategy, index) => ({ strategy, index }))
      .filter(({ strategy }) => strategy.description.trim());
    if (!filled.length) {
      showStatus("Describe at least one strategy first.", "error");
      return;
    }
    const readings = filled.map(({ strategy, index }) => {
      const reading = readPlan(strategy.description);
      showReading(index, reading.understood, reading.missing);
      return { name: displayName(strategy, index), reading };
    });
    const unreadable = readings.filter(({ reading }) => !reading.strategy);
    if (unreadable.length) {
      showStatus(
        `The app couldn't find when to enter a trade in ${unreadable.map(({ name }) => name).join(", ")}. See the hints under it, add a signal, and test again.`,
        "error",
      );
      return;
    }

    const symbols = [
      ...new Set(
        stocks.value
          .toUpperCase()
          .split(/[\s,]+/)
          .filter(Boolean),
      ),
    ];
    const bad = symbols.filter((symbol) => !TICKER.test(symbol));
    if (!symbols.length || bad.length) {
      showStatus(
        bad.length
          ? `"${bad[0]}" doesn't look like a ticker. Separate tickers with commas, like AAPL, MSFT.`
          : "Add at least one stock to test, like AAPL, MSFT.",
        "error",
      );
      return;
    }
    if (symbols.length > MAX_STOCKS) {
      showStatus(`Test up to ${MAX_STOCKS} stocks at a time.`, "error");
      return;
    }

    const testPeriod = draft.period;
    runButton.disabled = true;
    showStatus(
      `Loading ${PERIODS[testPeriod].span} of prices for ${symbols.length} stock${symbols.length === 1 ? "" : "s"}…`,
    );
    // Each stock's candles are loaded once and shared by every strategy.
    const settled = await Promise.allSettled(
      symbols.map((symbol) =>
        fetchChart(symbol, PERIODS[testPeriod].timeframe),
      ),
    );
    runButton.disabled = false;
    const loaded: Array<{ symbol: string; candles: Candle[] }> = [];
    const failed: string[] = [];
    settled.forEach((outcome, i) => {
      if (outcome.status === "fulfilled") {
        loaded.push({ symbol: symbols[i], candles: outcome.value.candles });
      } else {
        failed.push(symbols[i]);
      }
    });
    if (!loaded.length) {
      showStatus(
        "Couldn't load prices for any of those stocks. Check the tickers and your connection, then try again.",
        "error",
      );
      return;
    }

    tested = readings.map(({ name, reading }) => {
      const strategy = reading.strategy!;
      const results = loaded.map(({ symbol, candles }) =>
        summarize(symbol, candles, runBacktest(candles, strategy)),
      );
      return {
        name,
        results,
        loopholes: findLoopholes(strategy, results, testPeriod),
      };
    });
    renderComparison();
    showDetails(0);
    element("strategy-output").hidden = false;
    const trades = tested.reduce(
      (sum, strategy) => sum + scoreStrategy(strategy.results).trades,
      0,
    );
    showStatus(
      failed.length
        ? `Done, but couldn't load ${failed.join(", ")}.`
        : `Done: ${trades} simulated trades across ${tested.length} strateg${tested.length === 1 ? "y" : "ies"}. No real or paper money was used.`,
      failed.length ? "error" : "",
    );
  }

  addButton.addEventListener("click", () => {
    if (draft.strategies.length >= MAX_STRATEGIES) return;
    draft.strategies.push({ name: "", description: "" });
    saveDraft();
    renderSlots();
    slots.querySelectorAll("textarea")[draft.strategies.length - 1]?.focus();
  });
  runButton.addEventListener("click", () => void run());
  stocks.addEventListener("input", saveDraft);
  period.addEventListener("change", saveDraft);
  renderSlots();

  return { show() {}, hide() {} };
}
