import { cell, element } from "./dom";
import { direction, formatMoney, formatPercent } from "./format";
import {
  fridayClose,
  isPast,
  loadPredictions,
  MAX_PER_WEEK,
  openFriday,
  predictionProblem,
  predictionStats,
  savePredictions,
  score,
} from "./fridayPredictions";
import { fetchChart, fetchQuotes } from "./marketApi";

const RATING_ICONS = {
  Bullseye: "🎯",
  Great: "⭐",
  Good: "👍",
  Close: "〰️",
  Miss: "✗",
};

const fridayName = (friday: string) =>
  new Date(`${friday}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** The Predict mode on Practice: guess this Friday's close, scored after it. */
export function createPredictPanel(onStatsChange: () => void) {
  let list = loadPredictions(localStorage);
  const symbolInput = element<HTMLInputElement>("predict-symbol");
  const guessInput = element<HTMLInputElement>("predict-guess");
  const status = element("predict-status");
  /** The price of the ticker in the box, for the hint and the direction. */
  let current: { symbol: string; price: number } | null = null;

  function save() {
    savePredictions(localStorage, list);
    onStatsChange();
  }

  /** Fills in Friday closes for guesses whose Friday has passed. */
  async function scorePast() {
    const waiting = list.filter(
      (item) => item.actual === undefined && isPast(item.friday, Date.now()),
    );
    const symbols = [...new Set(waiting.map((item) => item.symbol))];
    let changed = false;
    await Promise.all(
      symbols.map(async (symbol) => {
        try {
          const candles = (await fetchChart(symbol, "1D")).candles;
          for (const item of waiting.filter((w) => w.symbol === symbol)) {
            const close = fridayClose(candles, item.friday);
            if (close !== null) {
              item.actual = close;
              changed = true;
            }
          }
        } catch {
          // Try again next time the view opens.
        }
      }),
    );
    if (changed) {
      save();
      render();
    }
  }

  async function lookUp() {
    const symbol = symbolInput.value.trim().toUpperCase();
    if (!symbol) return;
    try {
      const [quote] = await fetchQuotes([symbol]);
      if (!quote) throw new Error("not found");
      current = { symbol: quote.symbol, price: quote.price };
      element("predict-now").textContent =
        `${quote.symbol} is at ${formatMoney(quote.price)} now.`;
      if (!guessInput.value) guessInput.value = quote.price.toFixed(2);
    } catch {
      current = null;
      element("predict-now").textContent = `Couldn't find ${symbol}.`;
    }
  }

  function render() {
    const friday = openFriday(Date.now());
    element("predict-friday").textContent = fridayName(friday);
    const thisWeek = list.filter((item) => item.friday === friday);
    element("predict-count").textContent =
      `${thisWeek.length} of ${MAX_PER_WEEK} guesses this week`;

    element("predict-open").replaceChildren(
      ...list
        .filter((item) => item.actual === undefined)
        .map((item) => {
          const row = document.createElement("tr");
          const change = item.guess / item.priceThen - 1;
          row.append(
            cell(item.symbol, "symbol"),
            cell(fridayName(item.friday)),
            cell(formatMoney(item.priceThen)),
            cell(
              `${formatMoney(item.guess)} (${formatPercent(change)})`,
              direction(change),
            ),
            cell(
              isPast(item.friday, Date.now())
                ? "Getting Friday's close…"
                : "Waiting for Friday's close",
              "muted",
            ),
          );
          return row;
        }),
    );
    element("predict-open-empty").hidden = list.some(
      (item) => item.actual === undefined,
    );

    const scored = list
      .filter((item) => item.actual !== undefined)
      .sort((a, b) => b.friday.localeCompare(a.friday));
    element("predict-past-card").hidden = scored.length === 0;
    element("predict-past").replaceChildren(
      ...scored.map((item) => {
        const result = score(item)!;
        const row = document.createElement("tr");
        row.append(
          cell(fridayName(item.friday)),
          cell(item.symbol, "symbol"),
          cell(formatMoney(item.guess)),
          cell(formatMoney(item.actual!)),
          cell(`${(result.error * 100).toFixed(2)}%`),
          cell(
            `${RATING_ICONS[result.rating]} ${result.rating}`,
            result.rating === "Miss" ? "down" : "up",
          ),
          cell(
            result.rightDirection ? "✓" : "✗",
            result.rightDirection ? "up" : "down",
          ),
        );
        return row;
      }),
    );
  }

  symbolInput.addEventListener("change", () => {
    guessInput.value = "";
    void lookUp();
  });

  element("predict-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      const symbol = symbolInput.value.trim().toUpperCase();
      if (!current || current.symbol !== symbol) await lookUp();
      const friday = openFriday(Date.now());
      const guess = Number(guessInput.value);
      const problem = predictionProblem(list, symbol, guess, friday);
      if (problem || !current) {
        status.textContent = problem ?? `Couldn't find ${symbol}.`;
        status.className = "order-status error";
        return;
      }
      list = [
        ...list,
        {
          id: `${Date.now()}`,
          symbol,
          friday,
          guess: Math.round(guess * 100) / 100,
          priceThen: current.price,
          madeAt: Date.now(),
        },
      ];
      save();
      status.textContent = `Locked in: ${symbol} closes at ${formatMoney(guess)} on ${fridayName(friday)}. Check back after 4 PM New York time that day.`;
      status.className = "order-status";
      symbolInput.value = "";
      guessInput.value = "";
      element("predict-now").textContent = "";
      current = null;
      render();
    })();
  });

  return {
    show() {
      render();
      void scorePast();
    },
    stats: () => predictionStats(list),
  };
}
