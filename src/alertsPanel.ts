import {
  alerts,
  describeAlert,
  isWaiting,
  makeAlert,
  type PriceAlert,
} from "./alerts";
import type { CandleChart } from "./chartView";
import { cell, element, tradeTimeFormat } from "./dom";
import { formatMoney } from "./format";
import {
  type AlertCandles,
  describeIndicatorAlert,
  type IndicatorAlert,
  type IndicatorCondition,
  indicatorAlerts,
  isIndicatorWaiting,
  makeIndicatorAlert,
  type MovingAverage,
  readIndicator,
} from "./indicatorAlerts";
import { fetchChart, fetchQuotes } from "./marketApi";
import { store } from "./store";

/** Alerts that can still go off first, then by newest activity. */
function byActivity<T extends { firedAt?: number; createdAt: number }>(
  list: readonly T[],
  waiting: (alert: T) => boolean,
): T[] {
  return [...list].sort(
    (a, b) =>
      Number(!waiting(a)) - Number(!waiting(b)) ||
      (b.firedAt ?? b.createdAt) - (a.firedAt ?? a.createdAt),
  );
}

/**
 * The Alerts tab under the Trade chart: a form to set an alert, the list of
 * alerts, and dotted lines on the chart for the stock shown.
 */
export function createAlertsPanel(
  chart: CandleChart,
  currentSymbol: () => string,
): { render(): void; prepare(symbol: string): void } {
  const symbolInput = element<HTMLInputElement>("alert-symbol");
  const priceInput = element<HTMLInputElement>("alert-price");
  const status = element("alert-status");
  const kindSelect = element<HTMLSelectElement>("alert-kind");
  const directionSelect = element<HTMLSelectElement>("alert-direction");
  const levelInput = element<HTMLInputElement>("alert-level");
  const repeatBox = element<HTMLInputElement>("alert-repeat");
  let typedSymbol = false;

  /** Shows the fields for the chosen kind of alert. */
  function showKindFields() {
    const kind = kindSelect.value;
    element("alert-price-field").hidden = kind !== "price";
    element("alert-indicator-fields").hidden = kind === "price";
    element("alert-level-field").hidden = kind !== "rsi";
    element("alert-line-field").hidden = kind !== "average";
    directionSelect.options[0].textContent =
      kind === "rsi" ? "Rises above" : "Crosses above";
    directionSelect.options[1].textContent =
      kind === "rsi" ? "Falls below" : "Crosses below";
  }

  /** The indicator condition the form describes. */
  function formCondition(): IndicatorCondition {
    const direction = directionSelect.value as "above" | "below";
    return kindSelect.value === "rsi"
      ? { kind: "rsi", direction, level: Number(levelInput.value) }
      : {
          kind: "average",
          direction,
          line: element<HTMLSelectElement>("alert-line").value as MovingAverage,
        };
  }

  async function setIndicatorAlert(symbol: string) {
    const candles = element<HTMLSelectElement>("alert-candles")
      .value as AlertCandles;
    const condition = formCondition();
    let reading = null;
    if (symbol) {
      say(`Reading ${symbol}'s chart…`, "ok");
      try {
        const chart = await fetchChart(symbol, candles);
        reading = readIndicator(
          chart.candles.map((candle) => candle.close),
          condition,
        );
      } catch {
        say(
          `Couldn't load ${symbol}'s chart. Check the ticker and try again.`,
          "error",
        );
        return;
      }
    }
    const result = makeIndicatorAlert(
      symbol,
      candles,
      condition,
      reading,
      indicatorAlerts.waiting,
      Date.now(),
      repeatBox.checked,
    );
    if (typeof result === "string") {
      say(result, "error");
      return;
    }
    indicatorAlerts.add(result);
    typedSymbol = false;
    say(
      `Alert set: ${describeIndicatorAlert(result)}. It's checked about once a minute, and you'll get a notice on any page while the app is open.`,
      "ok",
    );
  }

  function say(message: string, tone: "ok" | "error") {
    status.textContent = message;
    status.className = tone === "error" ? "order-status error" : "order-status";
  }

  async function priceOf(symbol: string): Promise<number | undefined> {
    if (store.prices[symbol] !== undefined) return store.prices[symbol];
    try {
      return (await fetchQuotes([symbol]))[0]?.price;
    } catch {
      return undefined;
    }
  }

  /** "Went off 3 times · last 2:14 PM" for a repeating alert, or "Went off 2:14 PM". */
  function wentOff(alert: PriceAlert | IndicatorAlert, detail: string) {
    const when = tradeTimeFormat.format(alert.firedAt!);
    const count = alert.fires ?? 1;
    return alert.repeat
      ? `Went off ${count} time${count === 1 ? "" : "s"} · last ${when} ${detail} · waiting to cross back`
      : `Went off ${when} ${detail}`;
  }

  function statusCell(alert: PriceAlert): HTMLTableCellElement {
    if (alert.firedAt === undefined) return cell("Waiting", "muted");
    return cell(
      wentOff(alert, `at ${formatMoney(alert.firedPrice ?? alert.price)}`),
      "up",
    );
  }

  /** A row for an indicator alert, in the same columns as price alerts. */
  function indicatorRow(alert: IndicatorAlert): HTMLTableRowElement {
    const row = document.createElement("tr");
    const waiting = isIndicatorWaiting(alert);
    if (!waiting) row.className = "alert-done";
    const now = store.prices[alert.symbol];
    const action = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "text-link";
    button.textContent = waiting ? "Cancel" : "Remove";
    button.setAttribute(
      "aria-label",
      `${waiting ? "Cancel" : "Remove"} alert: ${describeIndicatorAlert(alert)}`,
    );
    button.addEventListener("click", () => indicatorAlerts.cancel(alert.id));
    action.append(button);
    row.append(
      cell(`📈 ${describeIndicatorAlert(alert)}`),
      cell(now === undefined ? "—" : formatMoney(now)),
      alert.firedAt === undefined
        ? cell("Waiting · checked each minute", "muted")
        : cell(wentOff(alert, `· ${alert.firedText ?? ""}`), "up"),
      action,
    );
    return row;
  }

  function render() {
    // Follow the chart's stock until the trader types a different one.
    if (!typedSymbol) symbolInput.value = currentSymbol();
    const indicatorList = byActivity(indicatorAlerts.all, isIndicatorWaiting);
    const list = byActivity(alerts.all, isWaiting);
    element("alert-rows").replaceChildren(
      ...list.map((alert) => {
        const row = document.createElement("tr");
        const waiting = isWaiting(alert);
        if (!waiting) row.className = "alert-done";
        const now = store.prices[alert.symbol];
        const action = document.createElement("td");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "text-link";
        button.textContent = waiting ? "Cancel" : "Remove";
        button.setAttribute(
          "aria-label",
          `${waiting ? "Cancel" : "Remove"} alert: ${describeAlert(alert)}`,
        );
        button.addEventListener("click", () => alerts.cancel(alert.id));
        action.append(button);
        row.append(
          cell(`🔔 ${describeAlert(alert)}`),
          cell(now === undefined ? "—" : formatMoney(now)),
          statusCell(alert),
          action,
        );
        return row;
      }),
      ...indicatorList.map(indicatorRow),
    );
    const waiting = alerts.waiting;
    const waitingCount = waiting.length + indicatorAlerts.waiting.length;
    const total = list.length + indicatorList.length;
    element("alerts-count").textContent = waitingCount
      ? String(waitingCount)
      : "";
    element("alerts-empty").hidden = total > 0;
    element("alert-clear").hidden = total === waitingCount;
    chart.setAlertLines(
      waiting
        .filter((alert) => alert.symbol === currentSymbol())
        .map((alert) => alert.price),
    );
  }

  symbolInput.addEventListener("input", () => {
    typedSymbol = symbolInput.value.trim() !== "";
  });

  element("alert-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      const symbol = symbolInput.value.trim().toUpperCase();
      if (kindSelect.value !== "price") {
        await setIndicatorAlert(symbol);
        return;
      }
      say(symbol ? `Getting ${symbol}'s price…` : "", "ok");
      const result = makeAlert(
        symbol,
        priceInput.value,
        symbol ? await priceOf(symbol) : undefined,
        alerts.waiting,
        Date.now(),
        repeatBox.checked,
      );
      if (typeof result === "string") {
        say(result, "error");
        return;
      }
      alerts.add(result);
      priceInput.value = "";
      typedSymbol = false;
      say(
        `Alert set: ${describeAlert(result)}. You'll get a notice on any page while the app is open.`,
        "ok",
      );
    })();
  });

  element("alert-clear").addEventListener("click", () => {
    alerts.clearFinished();
    indicatorAlerts.clearFinished();
  });
  alerts.onChange(render);
  indicatorAlerts.onChange(render);
  kindSelect.addEventListener("change", () => {
    showKindFields();
    status.textContent = "";
  });
  // Flipping the direction suggests the usual opposite RSI level.
  directionSelect.addEventListener("change", () => {
    if (kindSelect.value !== "rsi") return;
    if (directionSelect.value === "below" && levelInput.value === "70") {
      levelInput.value = "30";
    } else if (directionSelect.value === "above" && levelInput.value === "30") {
      levelInput.value = "70";
    }
  });
  showKindFields();

  return {
    render,
    /** Opens the Alerts tab ready to set an alert on `symbol`. */
    prepare(symbol: string) {
      element("tab-alerts").click();
      kindSelect.value = "price";
      showKindFields();
      symbolInput.value = symbol;
      typedSymbol = symbol !== currentSymbol();
      const price = store.prices[symbol];
      priceInput.value = price === undefined ? "" : price.toFixed(2);
      status.textContent = "";
      priceInput.focus();
      priceInput.select();
    },
  };
}
