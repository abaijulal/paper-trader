import {
  ColorType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { element, setSigned } from "./dom";
import { formatMoney, formatPercent, formatSignedMoney } from "./format";
import { type InvestMode, planProblem, simulateInvesting } from "./investCalc";
import { type Candle, fetchChart } from "./marketApi";

const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;
const VALUE_COLOR = "#26a69a";
const INVESTED_COLOR = "#787b86";

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** The "What if I'd invested" calculator on the Time machine tab. */
export function createInvestPanel() {
  const cache = new Map<string, Candle[]>();
  let chart: IChartApi | null = null;
  let valueLine: ISeriesApi<"Line"> | null = null;
  let investedLine: ISeriesApi<"Line"> | null = null;
  const status = element("invest-status");
  const startInput = element<HTMLInputElement>("invest-start");
  // Default to January 1 nine years ago, safely inside the 10 years of prices.
  startInput.value = `${new Date().getFullYear() - 9}-01-01`;
  startInput.max = new Date().toISOString().slice(0, 10);

  function say(text: string, tone: "" | "error" = "") {
    status.textContent = text;
    status.className = `order-status ${tone}`;
  }

  function drawChart(
    points: { time: number; value: number; invested: number }[],
  ) {
    if (!chart) {
      chart = createChart(element("invest-chart"), {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: "#1e222d" },
          textColor: "#b2b5be",
        },
        grid: {
          vertLines: { color: "#2a2e39" },
          horzLines: { color: "#2a2e39" },
        },
        rightPriceScale: { borderColor: "#2a2e39" },
        timeScale: { borderColor: "#2a2e39" },
      });
      valueLine = chart.addLineSeries({ color: VALUE_COLOR, lineWidth: 2 });
      investedLine = chart.addLineSeries({
        color: INVESTED_COLOR,
        lineWidth: 2,
        lineStyle: 2,
      });
    }
    valueLine?.setData(
      points.map((point) => ({
        time: point.time as UTCTimestamp,
        value: point.value,
      })),
    );
    investedLine?.setData(
      points.map((point) => ({
        time: point.time as UTCTimestamp,
        value: point.invested,
      })),
    );
    chart.timeScale().fitContent();
  }

  async function candlesFor(symbol: string): Promise<Candle[]> {
    const cached = cache.get(symbol);
    if (cached) return cached;
    const data = await fetchChart(symbol, "10Y");
    cache.set(symbol, data.candles);
    return data.candles;
  }

  async function run() {
    const symbol = element<HTMLInputElement>("invest-symbol")
      .value.trim()
      .toUpperCase();
    const amount = Number(element<HTMLInputElement>("invest-amount").value);
    const mode = element<HTMLSelectElement>("invest-mode").value as InvestMode;
    const start = startInput.value;
    if (!TICKER.test(symbol)) {
      say("Type a ticker symbol, like SPY or AAPL.", "error");
      return;
    }
    const problem = planProblem(amount, start);
    if (problem) {
      say(problem, "error");
      return;
    }
    say(`Working it out for ${symbol}…`);
    try {
      const candles = await candlesFor(symbol);
      const result = simulateInvesting(candles, start, amount, mode);
      if (!result || result.points.length < 2) {
        say("Pick a start date in the past.", "error");
        return;
      }
      element("invest-result").hidden = false;
      element("invest-value").textContent = formatMoney(result.value);
      element("invest-invested").textContent = formatMoney(result.invested);
      setSigned(
        "invest-gain",
        result.gain,
        `${formatSignedMoney(result.gain)} (${formatPercent(result.returnFraction)})`,
      );
      const plan =
        mode === "monthly"
          ? `${formatMoney(amount)} a month into ${symbol} since ${longDate(result.startDate)} (${result.buys} buys)`
          : `${formatMoney(amount)} into ${symbol} on ${longDate(result.startDate)}`;
      let sentence = `${plan} would be worth ${formatMoney(result.value)} today, against ${formatMoney(result.invested)} kept as cash.`;
      if (symbol !== "SPY") {
        // The same plan in the whole market, for comparison.
        const spy = simulateInvesting(
          await candlesFor("SPY"),
          start,
          amount,
          mode,
        );
        if (spy) {
          sentence += ` The same plan in SPY (the whole S&P 500) would be ${formatMoney(spy.value)}, so ${symbol} did ${result.value >= spy.value ? "better" : "worse"} by ${formatMoney(Math.abs(result.value - spy.value))}.`;
        }
      }
      element("invest-sentence").textContent = sentence;
      drawChart(result.points);
      const earliest = new Date(candles[0].time * 1000)
        .toISOString()
        .slice(0, 10);
      say(
        start < earliest
          ? `Prices only go back about 10 years, so this starts on ${longDate(result.startDate)}.`
          : result.startDate > start
            ? `Started on ${longDate(result.startDate)}, the first trading day on or after the date you picked.`
            : "",
      );
    } catch (error) {
      say(`Couldn't load ${symbol}: ${(error as Error).message}`, "error");
    }
  }

  element("invest-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void run();
  });

  return {
    /** Runs the starting example the first time the view opens. */
    show() {
      if (element("invest-result").hidden) void run();
    },
  };
}
