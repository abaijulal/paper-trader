/** A candle to draw in the cheat sheet, on a 0–100 price scale. */
interface Shape {
  open: number;
  high: number;
  low: number;
  close: number;
}

interface Entry {
  name: string;
  candles: Shape[];
  /** What it means, in a sentence or two. */
  meaning: string;
  /** Up, down, or either way, for the colored label. */
  lean: "bullish" | "bearish" | "neutral";
  /** The move it needs to come after to mean anything, shown as a tag. */
  after?: "rise" | "drop";
}

export const CHEAT_SHEET: { title: string; entries: Entry[] }[] = [
  {
    title: "One candle",
    entries: [
      {
        name: "Bullish marubozu",
        candles: [{ open: 22, high: 82, low: 20, close: 80 }],
        meaning:
          "A big green candle with almost no wicks: buyers were in control from the open to the close.",
        lean: "bullish",
      },
      {
        name: "Bearish marubozu",
        candles: [{ open: 80, high: 82, low: 20, close: 22 }],
        meaning:
          "A big red candle with almost no wicks: sellers were in control the whole time.",
        lean: "bearish",
      },
      {
        name: "Hammer",
        candles: [{ open: 62, high: 80, low: 15, close: 76 }],
        meaning:
          "A long lower wick after a drop: price fell, then buyers pushed it back up.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Hanging man",
        candles: [{ open: 76, high: 80, low: 15, close: 62 }],
        meaning:
          "The same shape as a hammer, but after a rise: sellers showed they can push price down hard.",
        lean: "bearish",
        after: "rise",
      },
      {
        name: "Inverted hammer",
        candles: [{ open: 30, high: 85, low: 22, close: 38 }],
        meaning:
          "A long upper wick after a drop: buyers tried to push up for the first time in a while.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Shooting star",
        candles: [{ open: 38, high: 85, low: 20, close: 24 }],
        meaning:
          "A long upper wick after a rise: price jumped, then sellers pushed it back down.",
        lean: "bearish",
        after: "rise",
      },
      {
        name: "Doji",
        candles: [{ open: 50, high: 80, low: 20, close: 51 }],
        meaning:
          "Opened and closed at about the same price: buyers and sellers were even. Often a pause before a turn.",
        lean: "neutral",
      },
    ],
  },
  {
    title: "Two candles",
    entries: [
      {
        name: "Bullish engulfing",
        candles: [
          { open: 60, high: 65, low: 40, close: 45 },
          { open: 40, high: 80, low: 35, close: 75 },
        ],
        meaning:
          "A green body swallows the red one before it: buyers took over.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Bearish engulfing",
        candles: [
          { open: 40, high: 62, low: 35, close: 58 },
          { open: 62, high: 66, low: 22, close: 25 },
        ],
        meaning:
          "A red body swallows the green one before it: sellers took over.",
        lean: "bearish",
        after: "rise",
      },
      {
        name: "Bullish harami",
        candles: [
          { open: 75, high: 78, low: 22, close: 25 },
          { open: 38, high: 55, low: 33, close: 52 },
        ],
        meaning:
          "A small green candle tucked inside a big red one: the selling is slowing down.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Bearish harami",
        candles: [
          { open: 25, high: 78, low: 22, close: 75 },
          { open: 62, high: 67, low: 45, close: 48 },
        ],
        meaning:
          "A small red candle tucked inside a big green one: the buying is slowing down.",
        lean: "bearish",
        after: "rise",
      },
      {
        name: "Piercing line",
        candles: [
          { open: 75, high: 77, low: 30, close: 32 },
          { open: 25, high: 65, low: 22, close: 62 },
        ],
        meaning:
          "Opens below the last red candle, then closes past its middle: buyers won back more than half the drop.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Dark cloud cover",
        candles: [
          { open: 30, high: 75, low: 28, close: 72 },
          { open: 78, high: 80, low: 40, close: 42 },
        ],
        meaning:
          "Opens above the last green candle, then closes below its middle: sellers took back more than half the rise.",
        lean: "bearish",
        after: "rise",
      },
    ],
  },
  {
    title: "Three candles",
    entries: [
      {
        name: "Morning star",
        candles: [
          { open: 80, high: 82, low: 38, close: 40 },
          { open: 36, high: 40, low: 30, close: 34 },
          { open: 38, high: 76, low: 36, close: 74 },
        ],
        meaning:
          "A big red candle, a small pause, then a big green one: the drop ran out of steam and buyers stepped in.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Evening star",
        candles: [
          { open: 20, high: 62, low: 18, close: 60 },
          { open: 64, high: 70, low: 62, close: 66 },
          { open: 62, high: 64, low: 22, close: 26 },
        ],
        meaning:
          "A big green candle, a small pause, then a big red one: the rise ran out of steam and sellers stepped in.",
        lean: "bearish",
        after: "rise",
      },
      {
        name: "Three white soldiers",
        candles: [
          { open: 20, high: 40, low: 18, close: 38 },
          { open: 30, high: 58, low: 28, close: 56 },
          { open: 48, high: 78, low: 46, close: 76 },
        ],
        meaning:
          "Three solid green candles, each opening inside the last and closing higher: a strong turn up.",
        lean: "bullish",
        after: "drop",
      },
      {
        name: "Three black crows",
        candles: [
          { open: 80, high: 82, low: 60, close: 62 },
          { open: 70, high: 72, low: 42, close: 44 },
          { open: 52, high: 54, low: 22, close: 24 },
        ],
        meaning:
          "Three solid red candles, each opening inside the last and closing lower: a strong turn down.",
        lean: "bearish",
        after: "rise",
      },
    ],
  },
];

/** Reading the whole chart, not just one candle. */
export const CHART_TIPS = [
  "Trend first: higher highs and higher lows mean an uptrend; lower highs and lower lows, a downtrend. Trends tend to continue more often than they flip.",
  "Support and resistance: prices where the stock turned before often matter again. A bounce off support is bullish; failing at resistance, bearish.",
  "Volume confirms: a big move on tall volume bars means more than one on thin volume.",
  "After a huge run up or down, the next few days often move back a little.",
  "One pattern alone is close to a coin flip. A pattern that agrees with the trend, at a support or resistance level, is worth much more.",
];

const SVG = "http://www.w3.org/2000/svg";
const UP = "#26a69a";
const DOWN = "#ef5350";
const FLAT = "#b2b5be";

/** Draws a few candles as a small picture. */
function drawCandles(candles: Shape[]): SVGSVGElement {
  const width = 24 * candles.length + 8;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} 100`);
  svg.setAttribute("width", String(width * 0.8));
  svg.setAttribute("height", "80");
  svg.setAttribute("aria-hidden", "true");
  const y = (price: number) => 100 - price;
  candles.forEach((candle, index) => {
    const x = 16 + index * 24;
    const color =
      Math.abs(candle.close - candle.open) < 2
        ? FLAT
        : candle.close > candle.open
          ? UP
          : DOWN;
    const wick = document.createElementNS(SVG, "line");
    wick.setAttribute("x1", String(x));
    wick.setAttribute("x2", String(x));
    wick.setAttribute("y1", String(y(candle.high)));
    wick.setAttribute("y2", String(y(candle.low)));
    wick.setAttribute("stroke", color);
    wick.setAttribute("stroke-width", "2");
    const body = document.createElementNS(SVG, "rect");
    const top = Math.max(candle.open, candle.close);
    body.setAttribute("x", String(x - 7));
    body.setAttribute("y", String(y(top)));
    body.setAttribute("width", "14");
    body.setAttribute(
      "height",
      String(Math.max(2, Math.abs(candle.close - candle.open))),
    );
    body.setAttribute("fill", color);
    svg.append(wick, body);
  });
  return svg;
}

const LEAN_LABELS = { bullish: "Up", bearish: "Down", neutral: "Either way" };

/** Fills `container` with the cheat sheet. */
export function renderCheatSheet(container: HTMLElement): void {
  const anatomy = document.createElement("div");
  anatomy.className = "cheat-anatomy";
  anatomy.append(drawCandles([{ open: 35, high: 90, low: 10, close: 70 }]));
  const anatomyText = document.createElement("p");
  anatomyText.textContent =
    "Each candle is one time period (one day here). The thick body runs from the open to the close: green if it closed higher, red if lower. The thin wicks reach the highest and lowest prices.";
  anatomy.append(anatomyText);

  const sections = CHEAT_SHEET.map((section) => {
    const block = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = section.title;
    const list = document.createElement("ul");
    list.className = "cheat-list";
    for (const entry of section.entries) {
      const item = document.createElement("li");
      const text = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = entry.name;
      const lean = document.createElement("span");
      lean.className = `cheat-lean lean-${entry.lean}`;
      lean.textContent = LEAN_LABELS[entry.lean];
      const meaning = document.createElement("p");
      meaning.textContent = entry.meaning;
      text.append(name, lean);
      if (entry.after) {
        const after = document.createElement("span");
        after.className = "cheat-after";
        after.textContent = `after a ${entry.after}`;
        text.append(after);
      }
      text.append(meaning);
      item.append(drawCandles(entry.candles), text);
      list.append(item);
    }
    block.append(heading, list);
    return block;
  });

  const tips = document.createElement("section");
  const tipsHeading = document.createElement("h3");
  tipsHeading.textContent = "Reading the whole chart";
  const tipList = document.createElement("ul");
  tipList.className = "cheat-tips";
  for (const tip of CHART_TIPS) {
    const item = document.createElement("li");
    item.textContent = tip;
    tipList.append(item);
  }
  tips.append(tipsHeading, tipList);

  container.replaceChildren(anatomy, ...sections, tips);
}
