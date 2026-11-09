import type { SeriesMarker, UTCTimestamp } from "lightweight-charts";
import { type CandleChart, createCandleChart } from "../chartView";
import { element, type Page, setSigned } from "../dom";
import { recordTimeRun } from "../badges";
import { createInvestPanel } from "../investPanel";
import { formatMoney, formatPercent, formatSignedMoney } from "../format";
import { type Candle, fetchChart } from "../marketApi";
import {
  buy,
  buyAndHoldValue,
  CONTEXT_DAYS,
  isFinished,
  nextDay,
  type Run,
  runValue,
  SCENARIOS,
  type Scenario,
  scenarioRange,
  sell,
  startRun,
  summarizeRun,
} from "../timeMachine";

const RUN_KEY = "paper-time-run-v1";
const PLAY_MS = 600;

const longDate = (candle: Candle) =>
  new Date(candle.time * 1000).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

function loadRun(): Run | null {
  try {
    const saved = JSON.parse(localStorage.getItem(RUN_KEY) ?? "null");
    return saved && typeof saved.index === "number" ? saved : null;
  } catch {
    return null;
  }
}

function saveRun(run: Run | null) {
  try {
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    // Without storage the run lasts until the page closes.
  }
}

/** The Time machine page: trade a famous stretch of history one day at a time. */
export function createTimeMachinePage(): Page {
  let run = loadRun();
  let scenario: Scenario | null = null;
  let candles: Candle[] = [];
  let chart: CandleChart | null = null;
  let playing: ReturnType<typeof setInterval> | null = null;
  const cache = new Map<string, Candle[]>();
  const status = element("tm-status");
  const sharesInput = element<HTMLInputElement>("tm-shares");

  function say(text: string, tone: "" | "error" = "") {
    status.textContent = text;
    status.className = `order-status ${tone}`;
  }

  function showPicker() {
    stop();
    scenario = null;
    element("tm-pick").hidden = false;
    element("tm-play").hidden = true;
    element("tm-pick-list").replaceChildren(
      ...SCENARIOS.map((item) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "card tm-scenario";
        const title = document.createElement("strong");
        title.textContent = item.title;
        const meta = document.createElement("span");
        meta.className = "muted";
        meta.textContent = `${item.symbol} · ${shortDate(item.start)} – ${shortDate(item.end)}`;
        const setup = document.createElement("p");
        setup.textContent = item.setup;
        card.append(title, meta, setup);
        card.addEventListener("click", () => void begin(item, null));
        return card;
      }),
    );
  }

  /** Loads a scenario's candles and starts (or resumes) a run. */
  async function begin(item: Scenario, resume: Run | null) {
    stop();
    scenario = item;
    element("tm-pick").hidden = true;
    element("tm-play").hidden = false;
    element("tm-title").textContent = item.title;
    element("tm-setup").textContent = item.setup;
    element("tm-end").hidden = true;
    say(`Loading ${item.symbol}…`);
    try {
      const data =
        cache.get(item.symbol) ??
        (await fetchChart(item.symbol, "10Y")).candles;
      cache.set(item.symbol, data);
      candles = data;
      const range = scenarioRange(candles, item);
      if (!range) {
        throw new Error(
          "that stretch is older than the 10 years of prices available",
        );
      }
      run =
        resume && resume.scenarioId === item.id
          ? resume
          : startRun(item.id, range);
      saveRun(run);
      chart ??= createCandleChart(element("tm-chart"));
      say(
        "You have $10,000. Buy or sell at today's close, then move to the next day.",
      );
      render(true);
    } catch (error) {
      say(`Couldn't load the chart: ${(error as Error).message}.`, "error");
    }
  }

  function render(refit = false) {
    if (!run || !scenario || candles.length === 0) return;
    const today = candles[run.index];
    if (refit) {
      chart?.show(
        candles.slice(Math.max(0, run.first - CONTEXT_DAYS), run.index + 1),
      );
    } else {
      chart?.update([today]);
    }
    const markers: SeriesMarker<UTCTimestamp>[] = run.trades.map((trade) => ({
      time: candles[trade.index].time as UTCTimestamp,
      position: trade.side === "buy" ? "belowBar" : "aboveBar",
      shape: trade.side === "buy" ? "arrowUp" : "arrowDown",
      color: trade.side === "buy" ? "#26a69a" : "#ef5350",
      text: `${trade.side === "buy" ? "Buy" : "Sell"} ${trade.shares}`,
    }));
    chart?.setMarkers(markers);

    const day = run.index - run.first + 1;
    const total = run.last - run.first + 1;
    element("tm-day").textContent =
      `Day ${day} of ${total} · ${longDate(today)}`;
    element("tm-price").textContent =
      `${scenario.symbol} closed at ${formatMoney(today.close)}`;
    const value = runValue(run, candles);
    const hold = buyAndHoldValue(run, candles);
    element("tm-value").textContent = formatMoney(value);
    setSigned(
      "tm-change",
      value - 10_000,
      `${formatSignedMoney(value - 10_000)} (${formatPercent(value / 10_000 - 1)})`,
    );
    element("tm-cash").textContent = formatMoney(run.cash);
    element("tm-holding").textContent = run.shares
      ? `${run.shares} shares (${formatMoney(run.shares * today.close)})`
      : "None";
    setSigned(
      "tm-hold",
      hold - 10_000,
      `${formatMoney(hold)} (${formatPercent(hold / 10_000 - 1)})`,
    );
    element("tm-afford").textContent =
      `You can buy up to ${Math.floor(run.cash / today.close)} shares.`;

    const finished = isFinished(run);
    for (const id of [
      "tm-next",
      "tm-skip",
      "tm-play-button",
      "tm-buy",
      "tm-sell",
      "tm-sell-all",
      "tm-buy-max",
    ]) {
      element<HTMLButtonElement>(id).disabled = finished;
    }
    if (finished) showEnd();
  }

  function showEnd() {
    if (!run || !scenario) return;
    stop();
    const summary = summarizeRun(run, candles);
    const beat = summary.edge > 0.001;
    const tied = Math.abs(summary.edge) <= 0.001;
    element("tm-end").hidden = false;
    const headline = element("tm-end-headline");
    headline.textContent = tied
      ? "You matched buy-and-hold."
      : beat
        ? `You beat buy-and-hold by ${formatPercent(summary.edge)}!`
        : `Buy-and-hold beat you by ${formatPercent(-summary.edge)}.`;
    headline.className = beat ? "up" : tied ? "" : "down";
    element("tm-end-numbers").textContent =
      `You finished with ${formatMoney(summary.value)} (${formatPercent(summary.returnFraction)}). Buying on day one and holding made ${formatPercent(summary.holdReturn)}. You made ${summary.trades} trade${summary.trades === 1 ? "" : "s"} and held shares on ${summary.daysInMarket} of ${summary.totalDays} days.`;
    element("tm-end-story").textContent = scenario.story;
    say("");
  }

  function stop() {
    if (playing) clearInterval(playing);
    playing = null;
    element("tm-play-button").textContent = "▶ Play";
  }

  function step(days = 1) {
    if (!run) return;
    const wasFinished = isFinished(run);
    for (let i = 0; i < days && run && !isFinished(run); i++) {
      run = nextDay(run);
      render();
    }
    saveRun(run);
    // Recorded once, as the last day arrives, for the Time machine badges.
    if (run && !wasFinished && isFinished(run) && scenario) {
      recordTimeRun(localStorage, scenario.id, summarizeRun(run, candles).edge);
    }
  }

  function order(side: "buy" | "sell", all = false) {
    if (!run) return;
    const price = candles[run.index].close;
    const shares = all ? run.shares : Number(sharesInput.value);
    const result =
      side === "buy" ? buy(run, shares, price) : sell(run, shares, price);
    if (typeof result === "string") {
      say(result, "error");
      return;
    }
    run = result;
    saveRun(run);
    say(
      `${side === "buy" ? "Bought" : "Sold"} ${shares} ${scenario?.symbol} at ${formatMoney(price)}.`,
    );
    render();
  }

  element("tm-next").addEventListener("click", () => step(1));
  element("tm-skip").addEventListener("click", () => step(5));
  element("tm-play-button").addEventListener("click", () => {
    if (playing) {
      stop();
      return;
    }
    element("tm-play-button").textContent = "❚❚ Pause";
    playing = setInterval(() => {
      if (!run || isFinished(run)) stop();
      else step(1);
    }, PLAY_MS);
  });
  element("tm-buy").addEventListener("click", () => order("buy"));
  element("tm-sell").addEventListener("click", () => order("sell"));
  element("tm-sell-all").addEventListener("click", () => order("sell", true));
  element("tm-buy-max").addEventListener("click", () => {
    if (!run) return;
    sharesInput.value = String(Math.floor(run.cash / candles[run.index].close));
  });
  // ---------- Famous stretches / What if I'd invested ----------

  const VIEW_KEY = "paper-time-view-v1";
  let view: "stretches" | "invest" = "stretches";
  try {
    if (localStorage.getItem(VIEW_KEY) === "invest") view = "invest";
  } catch {
    // Start on Famous stretches.
  }
  const invest = createInvestPanel();
  const subtitles = {
    stretches:
      "Trade through a famous stretch of market history one day at a time, with $10,000 of practice money. You can't see the future, just like back then.",
    invest:
      "See what money put into a stock in the past would be worth today: once, or a little every month.",
  };

  function showView(next: typeof view) {
    view = next;
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      // The view lasts until the page closes.
    }
    element("tm-view-stretches").setAttribute(
      "aria-pressed",
      String(view === "stretches"),
    );
    element("tm-view-invest").setAttribute(
      "aria-pressed",
      String(view === "invest"),
    );
    element("tm-subtitle").textContent = subtitles[view];
    element("tm-stretches").hidden = view !== "stretches";
    element("tm-invest").hidden = view !== "invest";
    if (view === "invest") {
      stop();
      invest.show();
    }
  }

  element("tm-view-stretches").addEventListener("click", () => {
    showView("stretches");
    if (!(scenario && run)) {
      const savedScenario = SCENARIOS.find(
        (item) => item.id === run?.scenarioId,
      );
      if (run && savedScenario) void begin(savedScenario, run);
      else showPicker();
    }
  });
  element("tm-view-invest").addEventListener("click", () => showView("invest"));

  for (const id of ["tm-back", "tm-again"]) {
    element(id).addEventListener("click", () => {
      run = null;
      saveRun(null);
      showPicker();
    });
  }

  return {
    show() {
      showView(view);
      if (view === "invest") return;
      if (scenario && run) return;
      const saved = run;
      const savedScenario = SCENARIOS.find(
        (item) => item.id === saved?.scenarioId,
      );
      if (saved && savedScenario) void begin(savedScenario, saved);
      else showPicker();
    },
    hide() {
      stop();
    },
  };
}
