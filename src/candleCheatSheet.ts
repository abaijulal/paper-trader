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
}

export const CHEAT_SHEET: { title: string; entries: Entry[] }[] = [
  {
    title: "One candle",
    entries: [
      {
        name: "Big green body",
        candles: [{ open: 25, high: 85, low: 20, close: 80 }],
        meaning:
          "Opened low, closed near the top: buyers were in control the whole time.",
        lean: "bullish",
      },
      {
        name: "Big red body",
        candles: [{ open: 80, high: 85, low: 20, close: 25 }],
        meaning:
          "Opened high, closed near the bottom: sellers were in control.",
        lean: "bearish",
      },
      {
        name: "Hammer",
        candles: [{ open: 62, high: 80, low: 15, close: 76 }],
        meaning:
          "A long lower wick: price dropped, then buyers pushed it back up. Strongest after a fall.",
        lean: "bullish",
      },
      {
        name: "Shooting star",
        candles: [{ open: 38, high: 85, low: 20, close: 24 }],
        meaning:
          "A long upper wick: price jumped, then sellers pushed it back down. Strongest after a rise.",
        lean: "bearish",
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
    title: "Two or three candles",
    entries: [
      {
        name: "Bullish engulfing",
        candles: [
          { open: 60, high: 65, low: 40, close: 45 },
          { open: 40, high: 80, low: 35, close: 75 },
        ],
        meaning:
          "A green body swallows the red one before it: buyers took over. A common turn up after a drop.",
        lean: "bullish",
      },
      {
        name: "Bearish engulfing",
        candles: [
          { open: 40, high: 62, low: 35, close: 58 },
          { open: 62, high: 66, low: 22, close: 25 },
        ],
        meaning:
          "A red body swallows the green one before it: sellers took over. A common turn down after a rise.",
        lean: "bearish",
      },
      {
        name: "Three in a row",
        candles: [
          { open: 20, high: 38, low: 17, close: 35 },
          { open: 35, high: 55, low: 32, close: 52 },
          { open: 52, high: 75, low: 49, close: 72 },
        ],
        meaning:
          "Several strong candles the same way show momentum. It can keep going, but after a long run a pause is common.",
        lean: "neutral",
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
      text.append(name, lean, meaning);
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
