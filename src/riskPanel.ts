import { element, setSigned } from "./dom";
import { formatMoney, formatPercent } from "./format";
import { type Candle, fetchChart, fetchQuotes } from "./marketApi";
import {
  beta,
  CONCENTRATED,
  drawdown,
  type Exposure,
  portfolioBeta,
  riskReport,
  riskWarnings,
} from "./risk";
import { setQuotes, store } from "./store";

/** Days of daily candles used to measure each stock's beta (about 6 months). */
const BETA_DAYS = 126;
const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;
const dateOf = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/** One horizontal bar per holding or sector, sized by its share of the account. */
function bars(
  id: string,
  items: (Exposure & { long?: boolean; note?: string })[],
) {
  element(id).replaceChildren(
    ...items.map((item) => {
      const row = document.createElement("li");
      const name = document.createElement("span");
      name.className = "risk-name";
      name.textContent = item.name;
      const track = document.createElement("span");
      track.className = "risk-track";
      const fill = document.createElement("span");
      fill.className = `risk-fill ${item.long === false ? "short" : ""} ${item.share > CONCENTRATED ? "big" : ""}`;
      fill.style.width = `${Math.min(100, item.share * 100)}%`;
      track.append(fill);
      const value = document.createElement("span");
      value.className = "risk-value";
      value.textContent = `${percent(item.share)} · ${formatMoney(Math.abs(item.value))}${item.note ? ` · ${item.note}` : ""}`;
      row.append(name, track, value);
      return row;
    }),
  );
}

/** The Risk view on Analysis: where the account's money is and what it could lose. */
export function createRiskPanel() {
  /** Betas worked out this visit, by symbol. */
  const betas: Record<string, number | null> = {};
  let spy: Candle[] | null = null;

  async function loadBetas(symbols: string[]) {
    const missing = symbols.filter((symbol) => !(symbol in betas));
    if (missing.length === 0) return;
    spy ??= (await fetchChart("SPY", "1D")).candles;
    const spyByDate = new Map(
      spy.map((candle) => [dateOf(candle), candle.close]),
    );
    await Promise.all(
      missing.map(async (symbol) => {
        try {
          const candles = (await fetchChart(symbol, "1D")).candles;
          // Only days both traded, so the moves line up.
          const shared = candles
            .filter((candle) => spyByDate.has(dateOf(candle)))
            .slice(-BETA_DAYS);
          betas[symbol] = beta(
            shared.map((candle) => candle.close),
            shared.map((candle) => spyByDate.get(dateOf(candle))!),
          );
        } catch {
          betas[symbol] = null;
        }
      }),
    );
  }

  function render() {
    const { account, prices } = store;
    const report = riskReport(account, prices);
    const fall = drawdown(store.history);
    const empty = report.holdings.length === 0 && report.optionsValue === 0;

    element("risk-invested").textContent = percent(report.invested);
    element("risk-cash").textContent = formatMoney(report.cash);
    element("risk-long-short").textContent =
      `${formatMoney(report.longValue)} / ${formatMoney(report.shortValue)}`;
    element("risk-stops").textContent = report.holdings.length
      ? `${formatMoney(report.stopRisk)} (${percent(report.accountValue > 0 ? report.stopRisk / report.accountValue : 0)})`
      : "—";
    setSigned("risk-worst", fall.worst, formatPercent(fall.worst));
    setSigned("risk-now", fall.current, formatPercent(fall.current));

    element("risk-empty").hidden = !empty;
    element("risk-detail").hidden = empty;
    if (!empty) {
      bars(
        "risk-holdings",
        report.holdings.map((holding) => ({
          ...holding,
          note: `${holding.long ? "long" : "short"}${holding.stopLoss === null ? ", no stop" : ""}`,
        })),
      );
      bars("risk-sectors", report.sectors);
      element("risk-options").hidden = report.optionsValue === 0;
      element("risk-options").textContent =
        `Options: ${formatMoney(report.optionsValue)} (${percent(report.accountValue > 0 ? report.optionsValue / report.accountValue : 0)} of the account). An option can lose all of its value, so treat this as fully at risk.`;
    }

    const sensitivity = portfolioBeta(
      report.holdings,
      betas,
      report.accountValue,
    );
    const betaLine = element("risk-beta");
    if (report.holdings.length === 0) {
      betaLine.textContent =
        "With no stocks held, a market move doesn't change your account.";
    } else if (sensitivity === null) {
      betaLine.textContent =
        "Working out how your stocks move with the market…";
    } else {
      const size = Math.abs(sensitivity).toFixed(1);
      betaLine.textContent =
        sensitivity >= 0
          ? `If the whole market (SPY) moves 1%, your account tends to move about ${size}% the same way.${sensitivity > 1.2 ? " That's jumpier than the market." : sensitivity < 0.5 ? " That's calmer than the market, partly thanks to cash." : ""}`
          : `If the whole market rises 1%, your account tends to fall about ${size}%, because of your shorts.`;
    }
    const betaList = report.holdings
      .filter((holding) => betas[holding.name] != null)
      .map((holding) => `${holding.name} ${betas[holding.name]!.toFixed(1)}×`);
    element("risk-beta-each").textContent = betaList.length
      ? `Each stock vs the market: ${betaList.join(", ")}.`
      : "";

    const warnings = riskWarnings(report, fall);
    element("risk-warnings").replaceChildren(
      ...(warnings.length
        ? warnings
        : [
            empty
              ? "Nothing at risk right now: you're all in cash."
              : "No warnings. Your holdings are spread out and protected by stops.",
          ]
      ).map((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
      }),
    );
    element("risk-warnings").classList.toggle("calm", warnings.length === 0);
  }

  return {
    async show() {
      render();
      const symbols = Object.keys(store.account.positions);
      if (symbols.length === 0) return;
      try {
        // Fresh prices first, since Analysis doesn't keep them updating.
        setQuotes(await fetchQuotes(symbols.slice(0, 20)));
      } catch {
        // Keep the last known prices.
      }
      render();
      try {
        await loadBetas(symbols);
      } catch {
        // The sensitivity line explains it couldn't be worked out.
      }
      render();
    },
  };
}
