import type { CandleChart, OrderLine } from "./chartView";
import { element, flashPrice, showToast } from "./dom";
import {
  direction,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from "./format";
import { fetchReplayChart, type Timeframe } from "./marketApi";
import { checkExitPlan } from "./orders";
import {
  type ExitPlan,
  CONTRACT_SIZE,
  contractLabel,
  isOpening,
  optionUnrealizedPnl,
  realizedPnl,
  sideLabel,
  type Side,
  type Trail,
  trailingStop,
  unrealizedPnl,
} from "./portfolio";
import {
  currentCandle,
  isFinished,
  type ReplaySession,
  replaySummary,
  replayTrade,
  startReplay,
  stepReplay,
} from "./replay";
import { rememberReplay, replayRecord } from "./replayHistory";
import {
  replayContract,
  replayOptionTrade,
  replayPremium,
  replayPrices,
  replayStrikes,
  replayVolatility,
} from "./replayOptions";

const input = (id: string) => element<HTMLInputElement>(id);

/** Candle times are exchange-local seconds, so read them as UTC to show New York times. */
const clockFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "numeric",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});

/** YYYY-MM-DD of the most recent weekday before today, the default day to replay. */
function lastWeekday(): string {
  const day = new Date();
  do {
    day.setDate(day.getDate() - 1);
  } while (day.getDay() === 0 || day.getDay() === 6);
  return [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  ].join("-");
}

function optionalPrice(id: string, label: string): number | undefined {
  const text = input(id).value.trim();
  if (text === "") return undefined;
  const price = Number(text);
  if (!(price > 0))
    throw new Error(`Enter the ${label} as a price, like 195.50.`);
  return price;
}

interface ReplayHooks {
  /** The symbol on the chart now. */
  symbol: () => string;
  /** Called when a session starts: the Trade page stops live updates. */
  onEnter: () => void;
  /** Called when the session ends: the Trade page goes back to live (reloading the chart unless told not to). */
  onExit: (reload: boolean) => void;
  /** Called after each redraw, so things read from the chart (the indicator legend) follow the replayed candles. */
  onRender: () => void;
}

/** Bar replay: pick a past day, then play or step through it and trade with a practice balance. */
export function createReplayControls(chart: CandleChart, hooks: ReplayHooks) {
  let session: ReplaySession | null = null;
  let timeframe: Timeframe = "5m";
  /** Names the session in the saved history, so saving it twice keeps one copy. */
  let sessionId = "";
  let timer: number | null = null;
  let shownPrice: number | undefined;
  const setup = element("replay-setup");
  const status = element("replay-status");

  function show(target: HTMLElement, text: string, tone = "") {
    target.textContent = text;
    target.className = `order-status ${tone}`;
  }

  // ---------- Setup ----------

  function openSetup(open: boolean) {
    setup.hidden = !open;
    element("replay-button").setAttribute(
      "aria-pressed",
      String(open || session !== null),
    );
    if (open && !input("replay-date").value) {
      input("replay-date").value = lastWeekday();
    }
  }

  async function start() {
    const date = input("replay-date").value;
    timeframe = element<HTMLSelectElement>("replay-timeframe")
      .value as Timeframe;
    const symbol = hooks.symbol();
    const message = element("replay-setup-status");
    if (!date) {
      show(message, "Pick a day to replay.", "error");
      return;
    }
    show(message, `Loading ${symbol} for ${date}…`);
    try {
      const chartData = await fetchReplayChart(symbol, timeframe, date);
      session = startReplay(chartData.symbol, date, chartData.candles);
      sessionId = String(Date.now());
      fillStrikes();
      show(message, "");
      openSetup(false);
      hooks.onEnter();
      element("replay-panel").hidden = false;
      element("replay-summary").hidden = true;
      chart.onOrderLineDragged(lineDragged);
      chart.show(session.candles.slice(0, session.cursor + 1));
      shownPrice = undefined;
      show(
        status,
        "The day is paused at the open. Press Play, or trade first.",
      );
      render();
    } catch (error) {
      show(message, (error as Error).message, "error");
    }
  }

  // ---------- Playing ----------

  function pause() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    element("replay-play").textContent = "▶ Play";
  }

  function play() {
    if (!session || isFinished(session)) return;
    pause();
    timer = window.setInterval(
      step,
      Number(element<HTMLSelectElement>("replay-speed").value),
    );
    element("replay-play").textContent = "❚❚ Pause";
  }

  function step() {
    if (!session) return;
    if (isFinished(session)) {
      pause();
      return;
    }
    const result = stepReplay(session);
    session = result.session;
    chart.update([currentCandle(session)]);
    result.events.forEach((event) =>
      showToast(`Replay: ${event.message}`, event.tone),
    );
    if (isFinished(session)) {
      pause();
      showSummary();
    }
    render();
  }

  /** Saves the session for Analysis → Replays; false when no trade was made. */
  function remember(): boolean {
    if (!session) return false;
    return rememberReplay(
      localStorage,
      replayRecord(session, {
        id: sessionId,
        timeframe,
        finished: isFinished(session),
        now: Date.now(),
      }),
    );
  }

  function showSummary() {
    if (!session) return;
    const saved = remember();
    const summary = replaySummary(session, replayPrices(session));
    const box = element("replay-summary");
    box.hidden = false;
    const title = document.createElement("strong");
    title.textContent = `Session over: ${formatSignedMoney(summary.pnl)} (${formatPercent(summary.pnl / 100_000)})`;
    const detail = document.createElement("span");
    detail.textContent =
      summary.closed === 0
        ? "No closed trades. Replay it again and try a setup."
        : `${summary.closed} closed trade${summary.closed === 1 ? "" : "s"}, ${summary.wins} won.` +
          (session.account.positions[session.symbol]
            ? " Your open position is valued at the last price."
            : "");
    if (saved) detail.textContent += " Saved under Analysis → Replays.";
    const again = document.createElement("button");
    again.type = "button";
    again.className = "ghost-button";
    again.textContent = "Replay this day again";
    again.addEventListener("click", () => void start());
    box.replaceChildren(title, detail, again);
  }

  // ---------- Trading ----------

  const stopKind = element<HTMLSelectElement>("replay-stop-kind");

  /** A trailing stop from the Stop box, when Trail $ or Trail % is chosen. */
  function replayTrail(): Trail | undefined {
    if (stopKind.value === "price") return undefined;
    const text = input("replay-stop").value.trim();
    if (text === "") return undefined;
    const amount = Number(text);
    if (!(amount > 0)) {
      throw new Error(
        stopKind.value === "%"
          ? "Enter how far the stop trails as a percent, like 2."
          : "Enter how far the stop trails in dollars, like 0.50.",
      );
    }
    return { amount, unit: stopKind.value as Trail["unit"] };
  }

  stopKind.addEventListener("change", () => {
    const kind = stopKind.value;
    element("replay-stop-label").textContent =
      kind === "price"
        ? "Stop price"
        : kind === "$"
          ? "Trail by $"
          : "Trail by %";
    input("replay-stop").placeholder =
      kind === "price" ? "Optional" : kind === "$" ? "Like 0.50" : "Like 2";
  });

  function trade(side: Side) {
    if (!session) return;
    try {
      const opening = isOpening(session.account, session.symbol, side);
      const trail = opening ? replayTrail() : undefined;
      const plan: ExitPlan = opening
        ? trail
          ? {
              trail,
              // Where it starts, for the check below; the fill sets it for real.
              stopLoss: trailingStop(
                currentCandle(session).close,
                trail,
                side === "buy",
              ),
              takeProfit: optionalPrice("replay-target", "target"),
            }
          : {
              stopLoss: optionalPrice("replay-stop", "stop"),
              takeProfit: optionalPrice("replay-target", "target"),
            }
        : {};
      const price = currentCandle(session).close;
      if (opening)
        checkExitPlan(price, plan, side === "buy" ? "long" : "short");
      const quantity = Number(input("replay-quantity").value);
      session = replayTrade(session, {
        symbol: session.symbol,
        side,
        quantity,
        ...plan,
      });
      const trade = session.account.trades[0];
      show(
        status,
        `${sideLabel(trade)} ${quantity} at ${formatMoney(price)}.`,
        side === "buy" ? "up" : "down",
      );
      input("replay-stop").value = "";
      input("replay-target").value = "";
      // A trade after the last candle changes the result already saved.
      if (isFinished(session)) remember();
    } catch (error) {
      show(status, (error as Error).message, "error");
    }
    render();
  }

  // ---------- Options ----------

  const optionType = element<HTMLSelectElement>("replay-option-type");
  const optionStrike = element<HTMLSelectElement>("replay-option-strike");

  /** Offers strikes around the day's opening price, starting at the nearest. */
  function fillStrikes() {
    if (!session) return;
    const strikes = replayStrikes(session);
    optionStrike.replaceChildren(
      ...strikes.map((strike) => new Option(strike.toFixed(2), String(strike))),
    );
    optionStrike.value = String(strikes[Math.floor(strikes.length / 2)]);
  }

  const chosenContract = () =>
    replayContract(
      session!,
      optionType.value as "call" | "put",
      Number(optionStrike.value),
    );

  function tradeOption(side: Side) {
    if (!session) return;
    try {
      const contract = chosenContract();
      const quantity = Number(input("replay-option-quantity").value);
      session = replayOptionTrade(session, contract, side, quantity);
      const trade = session.account.trades[0];
      show(
        status,
        `${sideLabel(trade)} ${quantity} ${contractLabel(session.symbol, contract)} at ${formatMoney(trade.price)}.`,
        side === "buy" ? "up" : "down",
      );
      if (isFinished(session)) remember();
    } catch (error) {
      show(status, (error as Error).message, "error");
    }
    render();
  }

  function renderOptions() {
    if (!session) return;
    const candle = currentCandle(session);
    const volatility = replayVolatility(session);
    const contract = chosenContract();
    const premium = replayPremium(contract, candle, volatility);
    const held =
      session.account.options[contract.contractSymbol]?.quantity ?? 0;
    element("replay-option-quote").textContent =
      `${contractLabel(session.symbol, contract)}: about ${formatMoney(premium)} a share, ${formatMoney(premium * CONTRACT_SIZE)} per contract.`;
    element("replay-option-buy").textContent =
      held < 0 ? "Buy to close" : "Buy";
    element("replay-option-sell").textContent =
      held > 0 ? "Sell to close" : "Sell to open";
    const prices = replayPrices(session);
    element("replay-options-held").replaceChildren(
      ...Object.values(session.account.options).map((position) => {
        const item = document.createElement("li");
        const mark = prices[position.contractSymbol];
        const pnl = optionUnrealizedPnl(position, mark);
        item.textContent = `${position.quantity > 0 ? `${position.quantity} ×` : `Sold ${-position.quantity} ×`} ${contractLabel(session!.symbol, position)} @ ${formatMoney(position.averageCost)} · now ${formatMoney(mark)} · ${formatSignedMoney(pnl)}`;
        item.className = direction(pnl);
        return item;
      }),
    );
  }

  /** Dragging a replay stop or target line moves it (checked against the current price). */
  function lineDragged(id: string, price: number, finished: boolean) {
    if (!session || !finished) return;
    const position = session.account.positions[session.symbol];
    if (!position) return;
    const plan = {
      stopLoss: id === "stop" ? price : position.stopLoss,
      takeProfit: id === "target" ? price : position.takeProfit,
    };
    try {
      checkExitPlan(
        currentCandle(session).close,
        plan,
        position.quantity > 0 ? "long" : "short",
      );
      session = {
        ...session,
        account: {
          ...session.account,
          positions: {
            ...session.account.positions,
            [session.symbol]: { ...position, ...plan },
          },
        },
      };
      show(
        status,
        `${id === "stop" ? "Stop" : "Target"} moved to ${formatMoney(price)}.`,
      );
    } catch (error) {
      show(status, (error as Error).message, "error");
    }
    render();
  }

  // ---------- Rendering ----------

  function render() {
    if (!session) return;
    hooks.onRender();
    const candle = currentCandle(session);
    const dayCandles = session.candles.length - session.startIndex;
    const shown = session.cursor - session.startIndex + 1;
    element("replay-day").textContent =
      `${session.symbol} · ${dayFormat.format(candle.time * 1000)} · ${timeframe}`;
    element("replay-clock").textContent =
      `${clockFormat.format(candle.time * 1000)} New York · candle ${shown} of ${dayCandles}`;
    element("replay-progress-bar").style.width =
      `${(shown / dayCandles) * 100}%`;
    element<HTMLButtonElement>("replay-play").disabled = isFinished(session);
    element<HTMLButtonElement>("replay-step").disabled = isFinished(session);

    // The header shows the replayed price, measured against the previous day's close.
    const previousClose =
      session.candles[session.startIndex - 1]?.close ??
      session.candles[session.startIndex].open;
    const priceText = element("quote-price");
    priceText.textContent = candle.close.toFixed(2);
    flashPrice(priceText, shownPrice, candle.close);
    shownPrice = candle.close;
    const change = candle.close - previousClose;
    const changeText = element("quote-change");
    changeText.textContent = `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(2)} (${formatPercent(change / previousClose)}) · replay`;
    changeText.className = `quote-change ${direction(change)}`;

    renderOptions();
    const position = session.account.positions[session.symbol];
    const summary = replaySummary(session, replayPrices(session));
    element("replay-value").textContent =
      `${formatMoney(summary.value)} (${formatSignedMoney(summary.pnl)})`;
    element("replay-position").textContent = position
      ? `${position.quantity > 0 ? "Long" : "Short"} ${Math.abs(position.quantity)} @ ${formatMoney(position.averageCost)}`
      : "None";
    const open = position ? unrealizedPnl(position, candle.close) : 0;
    const openText = element("replay-open-pnl");
    openText.textContent = formatSignedMoney(open);
    openText.className = direction(open);
    const realized = realizedPnl(session.account);
    const realizedText = element("replay-realized");
    realizedText.textContent = formatSignedMoney(realized);
    realizedText.className = direction(realized);
    element("replay-buy").textContent =
      position && position.quantity < 0 ? "Buy to cover" : "Buy";
    element("replay-sell").textContent =
      position && position.quantity > 0 ? "Sell" : "Short";

    chart.setCostLine(position ? position.averageCost : null);
    const lines: OrderLine[] = [];
    if (position?.stopLoss !== undefined) {
      lines.push({
        id: "stop",
        price: position.stopLoss,
        color: "#ef5350",
        title: "Stop",
      });
    }
    if (position?.takeProfit !== undefined) {
      lines.push({
        id: "target",
        price: position.takeProfit,
        color: "#26a69a",
        title: "Target",
      });
    }
    chart.setOrderLines(lines);

    element("replay-trades").replaceChildren(
      ...session.account.trades.slice(0, 8).map((trade) => {
        const item = document.createElement("li");
        const when = clockFormat.format(trade.time);
        const pnl =
          trade.realizedPnl === undefined
            ? ""
            : ` · ${formatSignedMoney(trade.realizedPnl)}`;
        // Option trades name their contract; stock trades are all in the replayed stock.
        const what = trade.contract
          ? ` ${contractLabel(trade.symbol, trade.contract)}`
          : "";
        item.textContent = `${when} ${sideLabel(trade)} ${trade.quantity}${what} @ ${formatMoney(trade.price)}${pnl}`;
        if (trade.realizedPnl !== undefined)
          item.className = direction(trade.realizedPnl);
        return item;
      }),
    );
  }

  /** Ends the session; `reload` false when the caller is about to load a chart itself. */
  function exit(reload = true) {
    if (!session) return;
    pause();
    if (remember() && !isFinished(session)) {
      showToast("Replay saved under Analysis → Replays.", "neutral");
    }
    session = null;
    element("replay-panel").hidden = true;
    openSetup(false);
    hooks.onExit(reload);
  }

  // ---------- Wiring ----------

  element("replay-button").addEventListener("click", () => {
    if (session) {
      exit();
    } else {
      openSetup(setup.hidden);
    }
  });
  element("replay-setup-close").addEventListener("click", () =>
    openSetup(false),
  );
  element("replay-start").addEventListener("click", () => void start());
  element("replay-play").addEventListener("click", () =>
    timer === null ? play() : pause(),
  );
  element("replay-step").addEventListener("click", () => {
    pause();
    step();
  });
  element("replay-speed").addEventListener("change", () => {
    if (timer !== null) play();
  });
  element("replay-buy").addEventListener("click", () => trade("buy"));
  element("replay-sell").addEventListener("click", () => trade("sell"));
  element("replay-option-buy").addEventListener("click", () =>
    tradeOption("buy"),
  );
  element("replay-option-sell").addEventListener("click", () =>
    tradeOption("sell"),
  );
  optionType.addEventListener("change", render);
  optionStrike.addEventListener("change", render);
  element("replay-exit").addEventListener("click", () => exit());
  document.addEventListener("keydown", (event) => {
    if (!session || element("page-trade").hidden) return;
    // Leave keys alone while typing in a box.
    if (
      event.target instanceof Element &&
      event.target.closest("input, select, textarea")
    ) {
      return;
    }
    if (event.key === " ") {
      event.preventDefault();
      if (timer === null) {
        play();
      } else {
        pause();
      }
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      pause();
      step();
    }
  });

  return {
    isActive: () => session !== null,
    exit,
    pause,
  };
}
