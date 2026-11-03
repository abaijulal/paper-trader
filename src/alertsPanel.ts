import { alerts, describeAlert, makeAlert, type PriceAlert } from "./alerts";
import type { CandleChart } from "./chartView";
import { cell, element, tradeTimeFormat } from "./dom";
import { formatMoney } from "./format";
import { fetchQuotes } from "./marketApi";
import { store } from "./store";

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
  let typedSymbol = false;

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

  function statusCell(alert: PriceAlert): HTMLTableCellElement {
    if (alert.firedAt === undefined) return cell("Waiting", "muted");
    return cell(
      `Went off ${tradeTimeFormat.format(alert.firedAt)} at ${formatMoney(alert.firedPrice ?? alert.price)}`,
      "up",
    );
  }

  function render() {
    // Follow the chart's stock until the trader types a different one.
    if (!typedSymbol) symbolInput.value = currentSymbol();
    const list = [...alerts.all].sort(
      (a, b) =>
        Number(a.firedAt !== undefined) - Number(b.firedAt !== undefined) ||
        (b.firedAt ?? b.createdAt) - (a.firedAt ?? a.createdAt),
    );
    element("alert-rows").replaceChildren(
      ...list.map((alert) => {
        const row = document.createElement("tr");
        if (alert.firedAt !== undefined) row.className = "alert-done";
        const now = store.prices[alert.symbol];
        const action = document.createElement("td");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "text-link";
        const waiting = alert.firedAt === undefined;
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
    );
    const waiting = alerts.waiting;
    element("alerts-count").textContent = waiting.length
      ? String(waiting.length)
      : "";
    element("alerts-empty").hidden = list.length > 0;
    element("alert-clear").hidden = list.length === waiting.length;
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
      say(symbol ? `Getting ${symbol}'s price…` : "", "ok");
      const result = makeAlert(
        symbol,
        priceInput.value,
        symbol ? await priceOf(symbol) : undefined,
        alerts.waiting,
        Date.now(),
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

  element("alert-clear").addEventListener("click", () =>
    alerts.clearFinished(),
  );
  alerts.onChange(render);

  return {
    render,
    /** Opens the Alerts tab ready to set an alert on `symbol`. */
    prepare(symbol: string) {
      element("tab-alerts").click();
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
