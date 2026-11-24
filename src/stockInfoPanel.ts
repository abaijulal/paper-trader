import { element } from "./dom";
import { daysUntil, loadEarnings, UPCOMING_DAYS, whenText } from "./earnings";
import { historySentence } from "./earningsHistory";
import {
  loadEarningsMoves,
  loadExpectedMove,
  moveSentence,
} from "./expectedMoveLoader";
import { formatMoney } from "./format";
import { fetchStockInfo, type StockInfo } from "./marketApi";
import { shortCount } from "./movers";
import {
  betaText,
  bigMoney,
  peText,
  rangePosition,
  rangeText,
} from "./stockInfo";
import { store } from "./store";
import { streaksSection } from "./streaksSection";

const percent = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

/** The About tab under the Trade chart: what the company is and its key numbers. */
export function createStockInfoPanel(currentSymbol: () => string) {
  const body = element("about-body");
  const status = element("about-status");
  const cache = new Map<string, StockInfo>();
  let shown = "";

  const isOpen = () =>
    element("tab-about").getAttribute("aria-selected") === "true";

  function stat(name: string, value: string, hint = ""): HTMLDivElement {
    const box = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = name;
    const detail = document.createElement("dd");
    detail.textContent = value;
    box.append(term, detail);
    if (hint) {
      const note = document.createElement("p");
      note.className = "muted about-hint";
      note.textContent = hint;
      box.append(note);
    }
    return box;
  }

  function rangeBar(info: StockInfo, price: number): HTMLElement | null {
    const { fiftyTwoWeekLow: low, fiftyTwoWeekHigh: high } = info;
    if (low === null || high === null) return null;
    const wrap = document.createElement("div");
    wrap.className = "about-range";
    const title = document.createElement("p");
    title.className = "about-range-title";
    title.textContent = `52-week range · ${rangeText(price, low, high)}`;
    const track = document.createElement("div");
    track.className = "about-range-track";
    track.setAttribute("role", "img");
    track.setAttribute(
      "aria-label",
      `Price ${formatMoney(price)} between the 52-week low ${formatMoney(low)} and high ${formatMoney(high)}`,
    );
    const marker = document.createElement("span");
    marker.className = "about-range-marker";
    marker.style.left = `${rangePosition(price, low, high) * 100}%`;
    track.append(marker);
    const ends = document.createElement("p");
    ends.className = "about-range-ends";
    const lowText = document.createElement("span");
    lowText.textContent = `Low ${formatMoney(low)}`;
    const nowText = document.createElement("strong");
    nowText.textContent = `Now ${formatMoney(price)}`;
    const highText = document.createElement("span");
    highText.textContent = `High ${formatMoney(high)}`;
    ends.append(lowText, nowText, highText);
    wrap.append(title, track, ends);
    return wrap;
  }

  function draw(info: StockInfo) {
    shown = info.symbol;
    const price = store.prices[info.symbol] ?? info.fiftyTwoWeekHigh ?? 0;
    const heading = document.createElement("h3");
    heading.textContent = `${info.name} (${info.symbol})`;
    const tags = document.createElement("p");
    tags.className = "muted about-tags";
    tags.textContent = [info.kind, info.sector, info.industry, info.place]
      .filter(Boolean)
      .join(" · ");

    const stats = document.createElement("dl");
    stats.className = "about-stats";
    stats.append(
      stat(
        info.isFundAssets ? "Fund assets" : "Market cap",
        info.marketCap === null ? "—" : bigMoney(info.marketCap),
        info.isFundAssets
          ? "Money the fund holds."
          : "What the whole company is worth at today's price.",
      ),
      stat(
        "P/E",
        info.trailingPE === null
          ? "—"
          : `${info.trailingPE.toFixed(1)}${info.forwardPE === null ? "" : ` (next year ${info.forwardPE.toFixed(1)})`}`,
        peText(info.trailingPE),
      ),
      stat(
        "Dividend",
        info.dividendYield ? `${percent(info.dividendYield)} a year` : "None",
        info.dividendYield
          ? "Cash paid to owners, as a share of the price."
          : "",
      ),
      stat(
        "Beta",
        info.beta === null ? "—" : info.beta.toFixed(2),
        betaText(info.beta),
      ),
      stat(
        "Average volume",
        info.averageVolume === null
          ? "—"
          : `${shortCount(info.averageVolume)} shares a day`,
      ),
      stat(
        "Sold short",
        info.shortPercentOfFloat === null
          ? "—"
          : `${percent(info.shortPercentOfFloat)} of shares`,
        info.shortPercentOfFloat !== null && info.shortPercentOfFloat >= 0.1
          ? "A lot of traders bet it falls; a rise can force them to buy back fast."
          : "",
      ),
    );

    const parts: HTMLElement[] = [heading, tags];
    const range = rangeBar(info, price);
    if (range) parts.push(range);
    parts.push(moveLine(info.symbol));
    parts.push(streaksSection(info.symbol, () => shown === info.symbol));
    parts.push(stats);
    if (info.summary) {
      const summary = document.createElement("p");
      summary.className = "about-summary";
      summary.textContent = info.summary;
      parts.push(summary);
    }
    const footer = document.createElement("p");
    footer.className = "muted about-footer";
    if (info.employees !== null) {
      footer.append(`${info.employees.toLocaleString("en-US")} employees. `);
    }
    if (info.website) {
      const link = document.createElement("a");
      link.href = info.website;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = info.website.replace(/^https:\/\/(www\.)?/, "");
      footer.append("Website: ", link, ". ");
    }
    footer.append("From Yahoo Finance.");
    parts.push(footer);
    body.replaceChildren(...parts);
    status.hidden = true;
  }

  /**
   * The expected move (through the next report when one is coming) and how
   * the stock moved after its last reports, filled in as they load.
   */
  function moveLine(symbol: string): HTMLElement {
    const box = document.createElement("div");
    box.className = "about-move";
    const line = document.createElement("p");
    line.className = "options-move";
    line.hidden = true;
    const past = document.createElement("p");
    past.className = "options-move muted";
    past.hidden = true;
    box.append(line, past);
    void (async () => {
      const report = (await loadEarnings([symbol])).get(symbol);
      const soon =
        report &&
        daysUntil(report, Date.now()) >= 0 &&
        daysUntil(report, Date.now()) <= UPCOMING_DAYS
          ? report
          : undefined;
      const [move, history] = await Promise.all([
        loadExpectedMove(symbol, soon?.time),
        loadEarningsMoves(symbol),
      ]);
      if (shown !== symbol) return;
      if (move) {
        line.textContent = `📏 ${soon ? `Through its earnings (${whenText(soon)}): ` : ""}${moveSentence(move)}`;
        line.hidden = false;
      }
      // Comparing only makes sense when the expected move spans a report.
      const sentence = history
        ? historySentence(history, soon && move ? move.fraction : undefined)
        : "";
      past.textContent = sentence ? `📊 ${sentence}` : "";
      past.hidden = sentence === "";
    })();
    return box;
  }

  /** Shows the current stock's profile if the tab is open, loading it the first time. */
  async function refresh() {
    if (!isOpen()) return;
    const symbol = currentSymbol();
    const saved = cache.get(symbol);
    if (saved) {
      if (shown !== symbol) draw(saved);
      return;
    }
    shown = "";
    body.replaceChildren();
    status.hidden = false;
    status.className = "empty";
    status.textContent = `Loading ${symbol}…`;
    try {
      const info = await fetchStockInfo(symbol);
      cache.set(symbol, info);
      if (currentSymbol() === symbol) draw(info);
    } catch (error) {
      if (currentSymbol() !== symbol) return;
      status.className = "empty error";
      status.textContent = `${(error as Error).message} Click About again to retry.`;
    }
  }

  element("tab-about").addEventListener("click", () => void refresh());

  return { refresh: () => void refresh() };
}
