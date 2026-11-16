import { formatMoney, formatSignedMoney } from "./format";
import {
  breakeven,
  payoffCurve,
  type PayoffInputs,
  type PayoffPoint,
} from "./payoff";

const WIDTH = 270;
const HEIGHT = 150;
const PAD = { top: 10, right: 8, bottom: 20, left: 8 };
const SVG = "http://www.w3.org/2000/svg";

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

/** Draws profit/loss vs stock price into `container`, with hover readouts in `readout`. */
export function drawPayoff(
  container: HTMLElement,
  readout: HTMLElement,
  inputs: PayoffInputs,
): void {
  drawProfitCurve(container, readout, {
    curve: payoffCurve(inputs),
    markers: [
      [inputs.spot, "#2962ff", "Now"],
      [breakeven(inputs), "#f0b90b", "Breakeven"],
    ],
    label: `Profit or loss at expiration. Breakeven ${formatMoney(breakeven(inputs))}.`,
    summary:
      inputs.side === "sell"
        ? `Max gain ${formatMoney(inputs.premium * inputs.contracts * 100)} (the premium) · breakeven ${formatMoney(breakeven(inputs))} · ${inputs.type === "call" ? "loss grows as the stock rises" : "loss grows as the stock falls"}`
        : `Max loss ${formatMoney(inputs.premium * inputs.contracts * 100)} · breakeven ${formatMoney(breakeven(inputs))} · ${inputs.type === "call" ? "gain grows as the stock rises" : "gain grows as the stock falls"}`,
  });
}

/** What to draw: the curve, dashed price markers, and the text when not hovering. */
export interface ProfitCurve {
  curve: PayoffPoint[];
  markers: [price: number, color: string, label: string][];
  label: string;
  summary: string;
}

/** Each chart's clip paths need their own ids when two charts are on the page. */
let chartCount = 0;

/** Draws any profit curve: green above zero, red below, with a hover readout. */
export function drawProfitCurve(
  container: HTMLElement,
  readout: HTMLElement,
  { curve, markers, label, summary }: ProfitCurve,
): void {
  const chartId = ++chartCount;
  const values = curve.flatMap((point) =>
    point.today === null
      ? [point.atExpiration]
      : [point.atExpiration, point.today],
  );
  const top = Math.max(...values, 0);
  const bottom = Math.min(...values, 0);
  const low = curve[0].price;
  const high = curve[curve.length - 1].price;
  const x = (price: number) =>
    PAD.left + ((price - low) / (high - low)) * (WIDTH - PAD.left - PAD.right);
  const y = (value: number) =>
    PAD.top +
    ((top - value) / (top - bottom || 1)) * (HEIGHT - PAD.top - PAD.bottom);
  const path = (pick: (index: number) => number | null) =>
    curve
      .map((point, index) => {
        const value = pick(index);
        return value === null
          ? ""
          : `${index ? "L" : "M"}${x(point.price).toFixed(1)},${y(value).toFixed(1)}`;
      })
      .join("");

  const chart = svg("svg", {
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    role: "img",
    "aria-label": label,
  });

  // Green where the expiration line is above zero, red below.
  const zeroY = y(0);
  const defs = svg("defs", {});
  for (const [id, clipY, clipHeight] of [
    [`payoff-gain-${chartId}`, 0, zeroY],
    [`payoff-loss-${chartId}`, zeroY, HEIGHT - zeroY],
  ] as const) {
    const clip = svg("clipPath", { id });
    clip.append(
      svg("rect", { x: 0, y: clipY, width: WIDTH, height: clipHeight }),
    );
    defs.append(clip);
  }
  chart.append(defs);
  const area = `${path((index) => curve[index].atExpiration)}L${x(high)},${zeroY}L${x(low)},${zeroY}Z`;
  chart.append(
    svg("path", {
      d: area,
      fill: "rgba(38,166,154,0.25)",
      "clip-path": `url(#payoff-gain-${chartId})`,
    }),
    svg("path", {
      d: area,
      fill: "rgba(239,83,80,0.25)",
      "clip-path": `url(#payoff-loss-${chartId})`,
    }),
    svg("line", {
      x1: PAD.left,
      x2: WIDTH - PAD.right,
      y1: zeroY,
      y2: zeroY,
      stroke: "#787b86",
      "stroke-width": 1,
    }),
  );

  // Today's price and breakeven markers.
  // Labels closer than this would overlap, so only the first one is written.
  const labelGap = 40;
  const labelled: number[] = [];
  for (const [price, color, name] of markers) {
    if (price < low || price > high) continue;
    chart.append(
      svg("line", {
        x1: x(price),
        x2: x(price),
        y1: PAD.top,
        y2: HEIGHT - PAD.bottom,
        stroke: color,
        "stroke-dasharray": "3 3",
        "stroke-width": 1,
      }),
    );
    const text = svg("text", {
      x: x(price),
      y: HEIGHT - 6,
      "text-anchor": "middle",
      "font-size": 9,
      fill: color,
    });
    text.textContent = name;
    if (labelled.every((spot) => Math.abs(spot - x(price)) >= labelGap)) {
      labelled.push(x(price));
      chart.append(text);
    }
  }

  if (curve[0].today !== null) {
    chart.append(
      svg("path", {
        d: path((index) => curve[index].today),
        fill: "none",
        stroke: "#b2b5be",
        "stroke-width": 1.2,
        "stroke-dasharray": "4 3",
      }),
    );
  }
  chart.append(
    svg("path", {
      d: path((index) => curve[index].atExpiration),
      fill: "none",
      stroke: "#d1d4dc",
      "stroke-width": 2,
    }),
  );

  // Hover: a dot on the expiration line and the numbers below the chart.
  const cursor = svg("line", {
    y1: PAD.top,
    y2: HEIGHT - PAD.bottom,
    stroke: "#d1d4dc",
    "stroke-width": 0.5,
    visibility: "hidden",
  });
  const dot = svg("circle", { r: 3, fill: "#d1d4dc", visibility: "hidden" });
  chart.append(cursor, dot);

  const describe = (index: number) => {
    const point = curve[index];
    const today =
      point.today === null ? "" : ` · today ${formatSignedMoney(point.today)}`;
    return `If the stock is at ${formatMoney(point.price)}: at expiration ${formatSignedMoney(point.atExpiration)}${today}`;
  };
  readout.textContent = summary;

  chart.addEventListener("pointermove", (event) => {
    const box = chart.getBoundingClientRect();
    const fraction = (event.clientX - box.left) / box.width;
    const index = Math.round(
      Math.max(
        0,
        Math.min(
          1,
          (fraction * WIDTH - PAD.left) / (WIDTH - PAD.left - PAD.right),
        ),
      ) *
        (curve.length - 1),
    );
    const point = curve[index];
    cursor.setAttribute("x1", String(x(point.price)));
    cursor.setAttribute("x2", String(x(point.price)));
    dot.setAttribute("cx", String(x(point.price)));
    dot.setAttribute("cy", String(y(point.atExpiration)));
    cursor.setAttribute("visibility", "visible");
    dot.setAttribute("visibility", "visible");
    readout.textContent = describe(index);
  });
  chart.addEventListener("pointerleave", () => {
    cursor.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    readout.textContent = summary;
  });

  container.replaceChildren(chart);
}
