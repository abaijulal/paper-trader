import { chanceText } from "../chanceOfProfit";
import { element, type Page } from "../dom";
import { formatMoney, formatSignedMoney } from "../format";
import {
  expectancy,
  MIN_TRADES,
  type Simulation,
  simulate,
  stockResults,
} from "../monteCarlo";
import { equity } from "../portfolio";
import { store } from "../store";
import { closedTrades } from "../tradeStats";

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 800;
const HEIGHT = 320;
const PAD = { left: 78, right: 16, top: 14, bottom: 30 };

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, String(value));
  }
  return node;
}

/** "$103,400 (+$3,400)". */
const outcome = (value: number, start: number) =>
  `${formatMoney(value)} (${formatSignedMoney(value - start)})`;

/** Draws the band, the sample runs, the middle run, and the starting line. */
function drawChart(chart: SVGSVGElement, result: Simulation) {
  const steps = result.bands.length - 1;
  const values = [
    ...result.bands.flatMap((band) => [band.low, band.high]),
    ...result.samples.flat(),
  ];
  let low = Math.min(...values);
  let high = Math.max(...values);
  const margin = (high - low) * 0.05 || result.start * 0.01;
  low = Math.max(0, low - margin);
  high += margin;
  const x = (step: number) =>
    PAD.left + (step / steps) * (WIDTH - PAD.left - PAD.right);
  const y = (value: number) =>
    PAD.top + ((high - value) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom);
  const line = (points: number[]) =>
    points
      .map((value, step) => `${step ? "L" : "M"}${x(step)},${y(value)}`)
      .join("");

  const parts: SVGElement[] = [];
  for (let tick = 0; tick <= 4; tick++) {
    const value = low + ((high - low) * tick) / 4;
    parts.push(
      svg("line", {
        x1: PAD.left,
        x2: WIDTH - PAD.right,
        y1: y(value),
        y2: y(value),
        class: "future-grid",
      }),
    );
    const label = svg("text", {
      x: PAD.left - 8,
      y: y(value) + 4,
      "text-anchor": "end",
      class: "future-axis",
    });
    label.textContent = formatMoney(Math.round(value / 100) * 100).replace(
      /\.00$/,
      "",
    );
    parts.push(label);
  }
  for (const step of [0, Math.round(steps / 2), steps]) {
    const label = svg("text", {
      x: x(step),
      y: HEIGHT - 8,
      "text-anchor": step === 0 ? "start" : step === steps ? "end" : "middle",
      class: "future-axis",
    });
    label.textContent = step === steps ? `${step} trades` : String(step);
    parts.push(label);
  }
  const top = result.bands.map((band, step) => `${x(step)},${y(band.high)}`);
  const bottom = result.bands
    .map((band, step) => `${x(step)},${y(band.low)}`)
    .reverse();
  parts.push(
    svg("polygon", {
      points: [...top, ...bottom].join(" "),
      class: "future-band",
    }),
  );
  for (const sample of result.samples) {
    parts.push(svg("path", { d: line(sample), class: "future-sample" }));
  }
  parts.push(
    svg("line", {
      x1: PAD.left,
      x2: WIDTH - PAD.right,
      y1: y(result.start),
      y2: y(result.start),
      class: "future-start",
    }),
  );
  parts.push(
    svg("path", {
      d: line(result.bands.map((band) => band.middle)),
      class: "future-middle",
    }),
  );
  chart.replaceChildren(...parts);
}

/**
 * The Future page: a Monte Carlo of the next 50, 100, or 250 trades, drawn
 * from the current account's real closed stock trades.
 */
export function createFuturePage(): Page {
  const tradesSelect = element<HTMLSelectElement>("future-trades");
  const chart = element("future-chart") as unknown as SVGSVGElement;

  function render() {
    const results = stockResults(closedTrades(store.account.trades));
    const enough = results.length >= MIN_TRADES;
    element("future-empty").hidden = enough;
    element("future-body").hidden = !enough;
    element("future-run").hidden = !enough;
    tradesSelect.hidden = !enough;
    if (!enough) {
      element("future-empty-text").textContent =
        `Close at least ${MIN_TRADES} stock trades to see where your trading could lead. You've closed ${results.length} so far.`;
      return;
    }
    const start = equity(store.account, store.prices);
    const trades = Number(tradesSelect.value);
    const result = simulate(results, start, trades)!;
    const wins = results.filter((pnl) => pnl > 0);
    const losses = results.filter((pnl) => pnl < 0);
    const average = (list: number[]) =>
      list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;

    const inputs: Array<[string, string, string?]> = [
      ["Trades used", String(results.length)],
      ["Win rate", `${Math.round((wins.length / results.length) * 100)}%`],
      ["Average win", formatSignedMoney(average(wins)), "up"],
      ["Average loss", formatSignedMoney(average(losses)), "down"],
      [
        "Per trade, on average",
        formatSignedMoney(expectancy(results)),
        expectancy(results) >= 0 ? "up" : "down",
      ],
    ];
    element("future-inputs").replaceChildren(
      ...inputs.map(([name, value, tone]) => {
        const box = document.createElement("div");
        const term = document.createElement("dt");
        term.textContent = name;
        const detail = document.createElement("dd");
        detail.textContent = value;
        if (tone) detail.className = tone;
        box.append(term, detail);
        return box;
      }),
    );

    drawChart(chart, result);

    const end = result.bands[result.bands.length - 1];
    const lines: Array<[string, string]> = [
      [
        `📈 Chance you end up after ${trades} trades`,
        chanceText(result.chanceUp),
      ],
      ["Middle run", outcome(end.middle, start)],
      ["Bad run (worst 1 in 10)", outcome(end.low, start)],
      ["Good run (best 1 in 10)", outcome(end.high, start)],
      [
        "💀 Chance of losing half your account along the way",
        chanceText(result.chanceHalfGone),
      ],
    ];
    element("future-outcomes").replaceChildren(
      ...lines.map(([name, value]) => {
        const item = document.createElement("li");
        const label = document.createElement("span");
        label.textContent = name;
        const strong = document.createElement("strong");
        strong.textContent = value;
        item.append(label, strong);
        return item;
      }),
    );

    element("future-note").textContent =
      losses.length === 0
        ? "Every stock trade so far was a win or broke even, so no run here can lose. Real trading will have losses: treat this as far too rosy."
        : `Starts from your account value now (${formatMoney(start)}) and assumes your trade sizes and results stay like your last ${results.length} closed stock trades. Options aren't counted.`;
  }

  element("future-run").addEventListener("click", render);
  tradesSelect.addEventListener("change", render);

  return {
    show() {
      document.title = "Future · Paper Trader";
      render();
    },
    hide() {
      document.title = "Paper Trader";
    },
  };
}
