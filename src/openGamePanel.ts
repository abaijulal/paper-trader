import type { SeriesMarker, UTCTimestamp } from "lightweight-charts";
import { type CandleChart, createCandleChart } from "./chartView";
import { element } from "./dom";
import { direction, formatMoney, formatSignedMoney } from "./format";
import { fetchReplayChart } from "./marketApi";
import {
  closeAll,
  finishOpenRound,
  loadOpenResults,
  type OpenResult,
  type OpenRound,
  openStats,
  openStatus,
  pickOpen,
  saveOpenResult,
  startOpenRound,
} from "./openGame";
import type { Side } from "./portfolio";
import { currentCandle, replayTrade, stepReplay } from "./replay";

const SPEEDS = [1, 2, 4];
/** Tries before giving up when picked days turn out to be holidays. */
const PICK_TRIES = 4;

const clock = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(11, 16);
const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * Practice → Trade the open: day-trade the first 30 minutes of a random
 * past day, one candle a second. `onResult` runs after each round so the
 * score strip can update.
 */
export function createOpenGamePanel(onResult: () => void) {
  let results = loadOpenResults(localStorage);
  let round: OpenRound | null = null;
  let chart: CandleChart | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let speed = 0;
  let loading = false;
  const status = element("open-status");
  const message = element("open-message");

  function chartView(): CandleChart {
    chart ??= createCandleChart(element("open-chart"));
    return chart;
  }

  function setPlaying(playing: boolean) {
    if (timer) clearInterval(timer);
    timer = playing ? setInterval(tick, 1000 / SPEEDS[speed]) : null;
    element("open-pause").textContent = playing ? "Pause" : "Resume";
  }

  function setTrading(enabled: boolean) {
    for (const id of ["open-buy", "open-sell", "open-close"]) {
      element<HTMLButtonElement>(id).disabled = !enabled;
    }
    element("open-pause").hidden = !enabled;
    element("open-faster").hidden = !enabled;
  }

  /** Buy and sell arrows on the candles where you traded. */
  function drawMarkers() {
    if (!round || !chart) return;
    const markers: SeriesMarker<UTCTimestamp>[] = [
      ...round.session.account.trades,
    ]
      .reverse()
      .map((trade) => ({
        time: (trade.time / 1000) as UTCTimestamp,
        position: trade.side === "buy" ? "belowBar" : "aboveBar",
        shape: trade.side === "buy" ? "arrowUp" : "arrowDown",
        color: trade.side === "buy" ? "#26a69a" : "#ef5350",
        text: `${trade.side === "buy" ? "B" : "S"} ${trade.quantity}`,
      }));
    chart.setMarkers(markers);
  }

  function renderStatus() {
    if (!round) return;
    const now = openStatus(round.session);
    const candle = currentCandle(round.session);
    const minute = round.session.cursor - round.session.startIndex + 1;
    element("open-clock").textContent =
      ` · ${clock(candle.time)} · minute ${minute} of 30`;
    element("open-price").textContent = now.price.toFixed(2);
    element("open-shares").textContent =
      now.shares < 0 ? `${now.shares} (short)` : String(now.shares);
    const pnl = element("open-pnl");
    pnl.textContent = formatSignedMoney(now.pnl);
    pnl.className = direction(now.pnl);
  }

  function renderBest() {
    const { best } = openStats(results);
    element("open-best").replaceChildren(
      ...best.map((result, index) => {
        const row = document.createElement("tr");
        const cells = [
          `#${index + 1}`,
          result.symbol,
          longDate.format(new Date(`${result.date}T12:00:00Z`)),
          `${result.trades} trades`,
          formatSignedMoney(result.pnl),
        ];
        cells.forEach((text, column) => {
          const cell = document.createElement("td");
          cell.textContent = text;
          if (column === 4) cell.className = direction(result.pnl);
          row.append(cell);
        });
        return row;
      }),
    );
    element("open-best-empty").hidden = best.length > 0;
  }

  function finish() {
    if (!round) return;
    setPlaying(false);
    setTrading(false);
    const { session, result } = finishOpenRound(round, Date.now());
    round = { ...round, session };
    results = saveOpenResult(localStorage, results, result);
    renderStatus();
    drawMarkers();
    // Show what happened after 10:00.
    chartView().update(round.rest);
    chartView().fit();
    status.textContent = `Round over: anything still open closed at ${formatMoney(currentCandle(round.session).close)} at 10:00.`;
    status.dataset.tone = "ok";
    showResult(result);
    renderBest();
    onResult();
    element("open-start").textContent = "Play again";
    element("open-start").hidden = false;
  }

  function showResult(result: OpenResult) {
    const box = element("open-result");
    const last = round?.rest[round.rest.length - 1];
    const tenOClock = currentCandle(round!.session).close;
    const dayMove = last ? (last.close - tenOClock) / tenOClock : null;
    const verdict =
      result.trades === 0
        ? "You sat this one out. Sometimes that's the right call."
        : result.pnl > 0
          ? "Nice: you finished the open ahead."
          : result.pnl < 0
            ? "The open got you this time. Look at where you got in."
            : "You broke even.";
    box.replaceChildren();
    const score = document.createElement("p");
    score.className = `open-score ${direction(result.pnl)}`;
    score.textContent = `Score: ${formatSignedMoney(result.pnl)}`;
    const about = document.createElement("p");
    about.textContent = `${verdict} That was ${result.symbol} on ${longDate.format(new Date(`${result.date}T12:00:00Z`))}.${
      dayMove === null
        ? ""
        : ` From 10:00 to the close it went ${dayMove >= 0 ? "up" : "down"} another ${Math.abs(dayMove * 100).toFixed(1)}% (shown on the chart).`
    }`;
    box.append(score, about);
    box.hidden = false;
  }

  function tick() {
    if (!round) return;
    if (round.session.cursor >= round.lastIndex) {
      finish();
      return;
    }
    round = { ...round, session: stepReplay(round.session).session };
    chartView().update([currentCandle(round.session)]);
    renderStatus();
    if (round.session.cursor >= round.lastIndex) finish();
  }

  async function start() {
    if (loading) return;
    loading = true;
    setPlaying(false);
    round = null;
    element("open-result").hidden = true;
    element("open-start").hidden = true;
    status.textContent = "";
    message.hidden = false;
    message.textContent = "Picking a stock and a day…";
    const today = new Date().toISOString().slice(0, 10);
    let lastError = "";
    for (let attempt = 0; attempt < PICK_TRIES && !round; attempt++) {
      const pick = pickOpen(today);
      try {
        const data = await fetchReplayChart(pick.symbol, "1m", pick.date);
        round = startOpenRound(data.symbol, pick.date, data.candles);
      } catch (error) {
        // A holiday or a gap in the data: try another day.
        lastError = (error as Error).message;
      }
    }
    loading = false;
    if (!round) {
      message.textContent = `Couldn't load a past day (${lastError}). Try again in a minute.`;
      element("open-start").hidden = false;
      element("open-start").textContent = "Try again";
      return;
    }
    message.hidden = true;
    chartView().show(round.session.candles.slice(0, round.session.cursor + 1));
    chart!.setMarkers([]);
    element("open-title").textContent =
      `${round.session.symbol} · ${longDate.format(new Date(`${round.session.date}T12:00:00Z`))}`;
    renderStatus();
    setTrading(true);
    setPlaying(true);
  }

  function trade(side: Side) {
    if (!round) return;
    const quantity = Number(element<HTMLInputElement>("open-quantity").value);
    try {
      round = {
        ...round,
        session: replayTrade(round.session, {
          symbol: round.session.symbol,
          side,
          quantity,
        }),
      };
      const done = round.session.account.trades[0];
      status.textContent = `${side === "buy" ? "Bought" : "Sold"} ${done.quantity} at ${formatMoney(done.price)}.`;
      status.dataset.tone = "ok";
    } catch (error) {
      status.textContent = (error as Error).message;
      status.dataset.tone = "error";
    }
    renderStatus();
    drawMarkers();
  }

  element("open-start").addEventListener("click", () => void start());
  element("open-buy").addEventListener("click", () => trade("buy"));
  element("open-sell").addEventListener("click", () => trade("sell"));
  element("open-close").addEventListener("click", () => {
    if (!round) return;
    round = { ...round, session: closeAll(round.session) };
    status.textContent = "Closed everything.";
    status.dataset.tone = "ok";
    renderStatus();
    drawMarkers();
  });
  element("open-pause").addEventListener("click", () =>
    setPlaying(timer === null),
  );
  element("open-faster").addEventListener("click", () => {
    speed = (speed + 1) % SPEEDS.length;
    element("open-faster").textContent = `Faster (${SPEEDS[speed]}×)`;
    if (timer) setPlaying(true);
  });

  renderBest();

  return {
    stats: () => openStats(results),
    show() {
      renderBest();
    },
    /** Pauses a round in play when you leave the mode or the page. */
    pause() {
      if (timer) setPlaying(false);
    },
  };
}
