import type { CandleChart, OrderLine } from "./chartView";
import { cell, element } from "./dom";
import { formatMoney, formatSignedMoney } from "./format";
import { type OrderTerm, orderGuide } from "./guides";
import { infoButton } from "./infoButton";
import type { ChartData } from "./marketApi";
import {
  cancelOrder,
  checkExitPlan,
  moveOrder,
  placeLimitOrder,
  setExitPlan,
  SETUPS,
} from "./orders";
import {
  type ExitPlan,
  type Order,
  placeMarketOrder,
  type Side,
  buyingPower,
  isOpening,
} from "./portfolio";
import { setAccount, store } from "./store";

const STOP_COLOR = "#ef5350";
const TARGET_COLOR = "#26a69a";
const LIMIT_COLOR = "#f0b90b";

const input = (id: string) => element<HTMLInputElement>(id);

/** A typed price, or undefined if the box is empty. Throws on anything else that isn't a price. */
function optionalPrice(id: string, label: string): number | undefined {
  const text = input(id).value.trim();
  if (text === "") return undefined;
  const price = Number(text);
  if (!(price > 0))
    throw new Error(`Enter the ${label} as a price, like 195.50.`);
  return price;
}

/**
 * "Risking $50.00 to make $100.00 (1 : 2.0)" for an entry price, share count, and plan.
 * The plan's side of the price tells long from short: a stop below the entry (or a target above) is a long.
 */
export function riskReward(
  entry: number,
  quantity: number,
  plan: ExitPlan,
): string {
  const long =
    plan.stopLoss !== undefined
      ? plan.stopLoss < entry
      : plan.takeProfit === undefined || plan.takeProfit > entry;
  const direction = long ? 1 : -1;
  const shares = Math.abs(quantity);
  const risk =
    plan.stopLoss !== undefined
      ? (entry - plan.stopLoss) * shares * direction
      : null;
  const reward =
    plan.takeProfit !== undefined
      ? (plan.takeProfit - entry) * shares * direction
      : null;
  if (risk !== null && reward !== null && risk > 0 && reward > 0) {
    return `Risking ${formatMoney(risk)} to make ${formatMoney(reward)} (1 : ${(reward / risk).toFixed(1)})`;
  }
  if (risk !== null && risk > 0) {
    return `Risking ${formatMoney(risk)} if the stop is hit`;
  }
  if (reward !== null && reward > 0) {
    return `${formatSignedMoney(reward)} if the target is hit`;
  }
  return "";
}

/** The Trade page's order ticket, exit-plan card, chart order lines, and open-orders tab. */
export function createOrderTicket(
  chart: CandleChart,
  current: () => ChartData | null,
) {
  let orderType: "market" | "limit" = "market";
  const status = element("order-status");
  const planStatus = element("plan-status");

  element<HTMLSelectElement>("ticket-setup").append(
    ...SETUPS.map((setup) => new Option(setup, setup)),
  );

  const quantity = () => Number(input("order-quantity").value);

  function show(target: HTMLElement, text: string, tone = "") {
    target.textContent = text;
    target.className = `order-status ${tone}`;
  }

  // ---------- Placing orders ----------

  function placeOrder(side: Side) {
    const data = current();
    if (!data) return;
    try {
      // A stop, target, and setup belong to trades that open (or add to) a position.
      const opening = isOpening(store.account, data.symbol, side);
      const plan: ExitPlan = opening
        ? {
            stopLoss: optionalPrice("ticket-stop", "stop loss"),
            takeProfit: optionalPrice("ticket-target", "take profit"),
          }
        : {};
      const order: Order = {
        symbol: data.symbol,
        side,
        quantity: quantity(),
        ...plan,
        setup: opening
          ? element<HTMLSelectElement>("ticket-setup").value
          : undefined,
        reason: input("ticket-reason").value.trim() || undefined,
      };
      if (orderType === "market") {
        if (opening) {
          checkExitPlan(data.price, plan, side === "buy" ? "long" : "short");
        }
        const verb = opening
          ? side === "buy"
            ? "Bought"
            : "Shorted"
          : side === "buy"
            ? "Bought back"
            : "Sold";
        setAccount(
          placeMarketOrder(store.account, order, data.price, Date.now()),
        );
        show(
          status,
          `${verb} ${order.quantity} ${data.symbol} at ${formatMoney(data.price)}.`,
          side === "buy" ? "up" : "down",
        );
      } else {
        const limit = optionalPrice("limit-price", "limit price");
        if (limit === undefined) throw new Error("Enter a limit price.");
        setAccount(placeLimitOrder(store.account, order, limit, Date.now()));
        show(
          status,
          `Limit ${side} placed: ${order.quantity} ${data.symbol} at ${formatMoney(limit)}. It fills if the price ${side === "buy" ? "drops" : "rises"} to it.`,
        );
      }
      for (const id of ["ticket-stop", "ticket-target", "ticket-reason"]) {
        input(id).value = "";
      }
      element<HTMLSelectElement>("ticket-setup").value = "";
    } catch (error) {
      show(status, (error as Error).message, "error");
    }
  }

  function setOrderType(type: "market" | "limit") {
    orderType = type;
    element("type-market").setAttribute(
      "aria-pressed",
      String(type === "market"),
    );
    element("type-limit").setAttribute(
      "aria-pressed",
      String(type === "limit"),
    );
    element("limit-field").hidden = type !== "limit";
    const data = current();
    if (type === "limit" && data && !input("limit-price").value) {
      input("limit-price").value = data.price.toFixed(2);
    }
    render();
  }

  // ---------- Exit plan on a position ----------

  function savePlan(plan: ExitPlan) {
    const data = current();
    if (!data) return;
    try {
      setAccount(setExitPlan(store.account, data.symbol, plan, data.price));
      show(
        planStatus,
        plan.stopLoss === undefined && plan.takeProfit === undefined
          ? "Exit plan removed."
          : "Exit plan saved. It sells automatically when the price gets there.",
        "up",
      );
    } catch (error) {
      show(planStatus, (error as Error).message, "error");
    }
  }

  function readPlanInputs(): ExitPlan {
    return {
      stopLoss: optionalPrice("plan-stop", "stop loss"),
      takeProfit: optionalPrice("plan-target", "take profit"),
    };
  }

  /** A line dragged on the chart: preview while moving, apply when let go. */
  function lineDragged(id: string, price: number, finished: boolean) {
    const data = current();
    const held = data ? store.account.positions[data.symbol] : undefined;
    if (!finished) {
      const name =
        id === "stop" ? "Stop" : id === "target" ? "Target" : "Limit";
      show(
        id === "stop" || id === "target" ? planStatus : status,
        `${name} → ${formatMoney(price)}`,
      );
      return;
    }
    if ((id === "stop" || id === "target") && held) {
      savePlan({
        stopLoss: id === "stop" ? price : held.stopLoss,
        takeProfit: id === "target" ? price : held.takeProfit,
      });
    } else {
      try {
        setAccount(moveOrder(store.account, id, price));
        show(status, `Limit order moved to ${formatMoney(price)}.`);
      } catch (error) {
        show(status, (error as Error).message, "error");
      }
    }
    // Snap lines back to the saved prices if the move was refused.
    render();
  }

  // ---------- Rendering ----------

  function render() {
    const data = current();
    const { account, prices } = store;
    const held = data ? account.positions[data.symbol] : undefined;

    // Ticket
    const shares = quantity();
    const entry =
      orderType === "limit" ? Number(input("limit-price").value) : data?.price;
    element("order-estimate").textContent =
      entry && shares > 0
        ? `≈ ${formatMoney(shares * entry)}${orderType === "limit" ? " at your limit" : ""}`
        : "";
    let planText = "";
    try {
      if (entry) {
        planText = riskReward(entry, shares, {
          stopLoss: optionalPrice("ticket-stop", "stop loss"),
          takeProfit: optionalPrice("ticket-target", "take profit"),
        });
      }
    } catch {
      // A half-typed price; say nothing until it's a number.
    }
    element("ticket-risk").textContent = planText;
    element("order-holding").textContent = held
      ? held.quantity > 0
        ? `You own ${held.quantity} at ${formatMoney(held.averageCost)} avg.`
        : `You're short ${-held.quantity} at ${formatMoney(held.averageCost)} avg.`
      : `Available to trade: ${formatMoney(buyingPower(account))}`;
    // Sell opens a short when you don't own the stock; Buy covers when you're short.
    element("buy-button").textContent =
      held && held.quantity < 0 ? "Buy to cover" : "Buy";
    element("sell-button").textContent =
      held && held.quantity > 0 ? "Sell" : "Short";

    // Exit plan card
    element("exit-plan-card").hidden = !held;
    if (held && data) {
      element("exit-plan-symbol").textContent =
        held.quantity > 0 ? data.symbol : `${data.symbol} (short)`;
      for (const [id, value] of [
        ["plan-stop", held.stopLoss],
        ["plan-target", held.takeProfit],
      ] as const) {
        if (document.activeElement !== input(id)) {
          input(id).value = value === undefined ? "" : value.toFixed(2);
        }
      }
      element("plan-risk").textContent = riskReward(
        held.averageCost,
        held.quantity,
        held,
      ).replace("Risking", "From your average cost: risking");
    }

    // Chart lines for this symbol
    const lines: OrderLine[] = [];
    if (held?.stopLoss !== undefined) {
      lines.push({
        id: "stop",
        price: held.stopLoss,
        color: STOP_COLOR,
        title: "Stop",
      });
    }
    if (held?.takeProfit !== undefined) {
      lines.push({
        id: "target",
        price: held.takeProfit,
        color: TARGET_COLOR,
        title: "Target",
      });
    }
    for (const order of account.orders) {
      if (order.symbol !== data?.symbol) continue;
      lines.push({
        id: order.id,
        price: order.limitPrice,
        color: LIMIT_COLOR,
        title: `${order.side === "buy" ? "Buy" : "Sell"} limit ${order.quantity}`,
      });
    }
    chart.setOrderLines(lines);

    // Open orders tab
    element("orders-rows").replaceChildren(
      ...account.orders.map((order) => {
        const row = document.createElement("tr");
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "ghost-button small";
        cancel.textContent = "Cancel";
        cancel.addEventListener("click", () => {
          setAccount(cancelOrder(store.account, order.id));
          show(status, `Cancelled the ${order.symbol} limit ${order.side}.`);
        });
        const actions = document.createElement("td");
        actions.append(cancel);
        const now = prices[order.symbol];
        row.append(
          cell(order.symbol, "symbol"),
          cell(
            order.side === "buy" ? "Buy" : "Sell",
            order.side === "buy" ? "up" : "down",
          ),
          cell(String(order.quantity)),
          cell(formatMoney(order.limitPrice)),
          cell(now === undefined ? "…" : formatMoney(now)),
          cell(
            new Date(order.createdAt).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            }),
            "muted",
          ),
          actions,
        );
        return row;
      }),
    );
    element("orders-empty").hidden = account.orders.length > 0;
    element("orders-count").textContent = account.orders.length
      ? String(account.orders.length)
      : "";
  }

  function showTab(tab: "positions" | "orders") {
    element("tab-positions").setAttribute(
      "aria-selected",
      String(tab === "positions"),
    );
    element("tab-orders").setAttribute(
      "aria-selected",
      String(tab === "orders"),
    );
    element("positions-body").hidden = tab !== "positions";
    element("orders-body").hidden = tab !== "orders";
  }

  // ---------- Wiring ----------

  element("buy-button").addEventListener("click", () => placeOrder("buy"));
  element("sell-button").addEventListener("click", () => placeOrder("sell"));
  element("type-market").addEventListener("click", () =>
    setOrderType("market"),
  );
  element("type-limit").addEventListener("click", () => setOrderType("limit"));

  /** ⓘ buttons that explain each order choice, with examples using the stock on screen. */
  function explain(name: string, term: OrderTerm) {
    return infoButton(
      name,
      () => {
        const data = current();
        return orderGuide(term, data?.symbol ?? "AAPL", data?.price ?? 200);
      },
      () =>
        element(term === "orderType" ? "order-type-row" : "ticket-plan-row"),
    );
  }
  element("order-type-row").append(explain("Market or Limit", "orderType"));
  element("ticket-stop-name").append(explain("a stop loss", "stopLoss"));
  element("ticket-target-name").append(explain("take profit", "takeProfit"));
  for (const id of [
    "order-quantity",
    "limit-price",
    "ticket-stop",
    "ticket-target",
  ]) {
    input(id).addEventListener("input", render);
  }
  element("plan-save").addEventListener("click", () => {
    try {
      savePlan(readPlanInputs());
    } catch (error) {
      show(planStatus, (error as Error).message, "error");
    }
  });
  element("plan-clear").addEventListener("click", () => savePlan({}));
  element("tab-positions").addEventListener("click", () =>
    showTab("positions"),
  );
  element("tab-orders").addEventListener("click", () => showTab("orders"));
  chart.onOrderLineDragged(lineDragged);

  return {
    render,
    /** Takes back dragging of chart order lines (after replay borrowed it). */
    attachLineDrag() {
      chart.onOrderLineDragged(lineDragged);
    },
    /** Clears messages about the previous symbol. */
    symbolChanged() {
      status.textContent = "";
      planStatus.textContent = "";
      input("limit-price").value = "";
      if (orderType === "limit") setOrderType("limit");
    },
  };
}
