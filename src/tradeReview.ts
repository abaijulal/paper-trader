import type { SeriesMarker, UTCTimestamp } from "lightweight-charts";
import { type CandleChart, createCandleChart } from "./chartView";
import { element } from "./dom";
import { direction, formatMoney, formatSignedMoney } from "./format";
import { type Candle, fetchReplayChart, type Timeframe } from "./marketApi";
import type { Trade } from "./portfolio";
import { store } from "./store";
import { recordWhatIf } from "./badges";
import { closedTrades } from "./tradeStats";
import { newYorkDay, takeaway, toNewYorkClock, whatIfs } from "./whatIf";

const DAY_MS = 86_400_000;
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const dayAndTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** The candle that contains `seconds`: the last one starting at or before it. */
function candleAt(candles: Candle[], seconds: number): Candle | undefined {
  let found: Candle | undefined;
  for (const candle of candles) {
    if (candle.time <= seconds) found = candle;
  }
  return found;
}

/** The "What if" panel on the Log page for one closed stock trade. */
export function createTradeReview() {
  const card = element("review-card");
  const status = element("review-status");
  const list = element("review-list");
  let chart: CandleChart | null = null;
  /** Bumped on every open, so a slow reply for an older trade is ignored. */
  let version = 0;

  function close() {
    card.hidden = true;
    version++;
  }

  async function open(sell: Trade) {
    recordWhatIf(localStorage);
    const round = closedTrades(store.account.trades).find(
      (item) => item.closedAt === sell.time && item.symbol === sell.symbol,
    );
    if (!round || (round.kind !== "stock" && round.kind !== "short")) return;
    const mine = ++version;
    const long = round.kind === "stock";
    card.hidden = false;
    element("review-title").textContent =
      `What if: ${round.symbol}, ${long ? "sold" : "covered"} ${dayAndTime.format(round.closedAt)}`;
    element("review-takeaway").textContent = "";
    list.replaceChildren();
    card.scrollIntoView({ behavior: "smooth", block: "start" });

    const age = Date.now() - round.closedAt;
    const timeframe: Timeframe | null =
      age <= 29 * DAY_MS ? "1m" : age <= 59 * DAY_MS ? "5m" : null;
    element("review-chart").hidden = timeframe === null;
    if (timeframe === null) {
      status.textContent =
        "This trade is more than 60 days old, and minute-by-minute prices only go back that far.";
      return;
    }
    status.textContent = `Loading ${round.symbol} for that day…`;
    try {
      const closedAt = round.closedAt / 1000;
      const openedAt = round.openedAt / 1000;
      const data = await fetchReplayChart(
        round.symbol,
        timeframe,
        newYorkDay(closedAt),
      );
      if (mine !== version) return;
      const entryClock = toNewYorkClock(openedAt);
      const exitClock = toNewYorkClock(closedAt);
      const dayOf = (seconds: number) =>
        new Date(seconds * 1000).toISOString().slice(0, 10);
      const shown = data.candles.filter((candle) => {
        const day = dayOf(candle.time);
        return day >= dayOf(entryClock) && day <= dayOf(exitClock);
      });
      chart ??= createCandleChart(element("review-chart"));
      chart.show(shown.length > 0 ? shown : data.candles);
      const entryCandle = candleAt(data.candles, entryClock);
      const exitCandle = candleAt(data.candles, exitClock);
      const markers: SeriesMarker<UTCTimestamp>[] = [];
      if (entryCandle) {
        markers.push({
          time: entryCandle.time as UTCTimestamp,
          position: long ? "belowBar" : "aboveBar",
          shape: long ? "arrowUp" : "arrowDown",
          color: long ? "#26a69a" : "#ef5350",
          text: `${long ? "Bought" : "Shorted"} ${formatMoney(round.entryPrice)}`,
        });
      }
      if (exitCandle) {
        markers.push({
          time: exitCandle.time as UTCTimestamp,
          position: long ? "aboveBar" : "belowBar",
          shape: long ? "arrowDown" : "arrowUp",
          color: "#f0b90b",
          text: `${long ? "Sold" : "Covered"} ${formatMoney(round.exitPrice)}`,
        });
      }
      // Markers must be in time order.
      chart.setMarkers(markers.sort((a, b) => a.time - b.time));

      const results = whatIfs(
        {
          long,
          quantity: round.quantity,
          entryPrice: round.entryPrice,
          exitPrice: round.exitPrice,
          closedAt,
          takeProfit: sell.takeProfit,
          stopLoss: sell.stopLoss,
        },
        data.candles,
      );
      status.textContent = `You ${long ? "bought" : "shorted"} ${round.quantity} at ${formatMoney(round.entryPrice)} and ${long ? "sold" : "covered"} at ${formatMoney(round.exitPrice)}: ${formatSignedMoney(round.pnl)}. Here's what other exits would have made.`;
      list.replaceChildren(
        ...results.map((result) => {
          const item = document.createElement("li");
          const label = document.createElement("span");
          // Back from the New York clock to real time, shown in the trader's own time zone like the Log.
          const real = result.time - (exitClock - closedAt);
          label.textContent = `${result.label} (${clock.format(real * 1000)})`;
          const pnl = document.createElement("strong");
          pnl.className = direction(result.pnl);
          pnl.textContent = formatSignedMoney(result.pnl);
          const compare = document.createElement("span");
          compare.className = `review-diff ${direction(result.difference)}`;
          compare.textContent =
            Math.abs(result.difference) < 0.01
              ? "same as you"
              : `${formatMoney(Math.abs(result.difference))} ${result.difference > 0 ? "better" : "worse"}`;
          item.append(label, pnl, compare);
          return item;
        }),
      );
      element("review-takeaway").textContent = takeaway(results, round.pnl);
    } catch (error) {
      if (mine !== version) return;
      status.textContent = `Couldn't load that day's prices: ${(error as Error).message}`;
    }
  }

  element("review-close").addEventListener("click", close);
  return { open, close };
}
