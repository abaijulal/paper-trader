import type { CandleChart, OrderLine } from "./chartView";
import { cell, element } from "./dom";
import { formatMoney, formatSignedMoney } from "./format";
import { type OrderTerm, orderGuide } from "./guides";
import { confirmAfterBreath } from "./breatheCard";
import { infoButton } from "./infoButton";
import {
  DEFAULT_RISK_PERCENT,
  type PositionSize,
  sizePosition,
} from "./positionSize";
import type { ChartData } from "./marketApi";
import {
  bracketText,
  cancelOrder,
  checkExitPlan,
  moveOrder,
  placeLimitOrder,
  setExitPlan,
  autoChecklist,
  CHECKLIST,
  MOODS,
  SETUPS,
} from "./orders";
import {
  type ExitPlan,
  type Order,
  placeMarketOrder,
  type Side,
  type Trail,
  buyingPower,
  equity,
  isOpening,
  trailingStop,
  trailText,
} from "./portfolio";
import { revengeWarnings } from "./revengeGuard";
import { cachedEarnings, earningsWarning, loadEarnings } from "./earnings";
import { setAccount, store } from "./store";
import { tierLocked, UNLOCKS_EVENT } from "./unlocks";

const STOP_COLOR = "#ef5350";
const TARGET_COLOR = "#26a69a";
const LIMIT_COLOR = "#f0b90b";

const input = (id: string) => element<HTMLInputElement>(id);
const RISK_KEY = "paper-risk-percent-v1";

function loadRiskPercent(): number {
  try {
    const saved = Number(localStorage.getItem(RISK_KEY));
    return saved > 0 && saved <= 100 ? saved : DEFAULT_RISK_PERCENT;
  } catch {
    return DEFAULT_RISK_PERCENT;
  }
}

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

  // ---------- Stop type: a price, or a trail in $ or % ----------

  let stopKind: "price" | Trail["unit"] = "price";

  /** The trail typed in the stop box, when the stop type is a trail. */
  function ticketTrail(): Trail | undefined {
    if (stopKind === "price") return undefined;
    const text = input("ticket-stop").value.trim();
    if (text === "") return undefined;
    const amount = Number(text);
    if (!(amount > 0)) {
      throw new Error(
        stopKind === "%"
          ? "Enter how far the stop trails as a percent, like 2."
          : "Enter how far the stop trails in dollars, like 0.50.",
      );
    }
    return { amount, unit: stopKind };
  }

  /**
   * The stop price the ticket would set from `entry`: the typed price, or
   * where a trail starts (below a buy, above a short).
   */
  function ticketStop(entry: number | undefined, long = true) {
    const trail = ticketTrail();
    if (trail) return entry ? trailingStop(entry, trail, long) : undefined;
    return stopKind === "price"
      ? optionalPrice("ticket-stop", "stop loss")
      : undefined;
  }

  function setStopKind(kind: typeof stopKind) {
    stopKind = kind;
    document
      .querySelectorAll<HTMLButtonElement>("[data-stop-kind]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.stopKind === kind),
        ),
      );
    input("ticket-stop").placeholder =
      kind === "price"
        ? "Optional"
        : kind === "$"
          ? "Trail, e.g. 0.50"
          : "Trail, e.g. 2";
    input("ticket-stop").step = kind === "%" ? "0.1" : "0.01";
    render();
  }

  /** Under the stop box: where a trail starts and how it moves. */
  function renderStopNote(entry: number | undefined) {
    const note = element("stop-kind-note");
    let trail: Trail | undefined;
    try {
      trail = ticketTrail();
    } catch {
      trail = undefined;
    }
    note.hidden = stopKind === "price";
    note.textContent =
      trail && entry
        ? `Starts at ${formatMoney(trailingStop(entry, trail, true))} on a buy and moves up ${trailText(trail)} behind each new high. It never moves down.`
        : `Type how far the stop stays behind the price, in ${stopKind === "%" ? "percent" : "dollars"}.`;
  }

  // ---------- Mood and pre-trade checklist ----------

  let mood: string | null = null;
  /** The checklist items only the trader can judge (trend, calm). */
  const manualChecks = new Set<string>();
  let autoChecks = { stop: false, reward: false };

  function checklistPassed(): string[] {
    return CHECKLIST.map((item) => item.id).filter((id) =>
      id === "stop" || id === "reward" ? autoChecks[id] : manualChecks.has(id),
    );
  }

  function renderMoodAndChecklist(entry: number | undefined) {
    let stop: number | undefined;
    let target: number | undefined;
    try {
      stop = ticketStop(entry);
      target = optionalPrice("ticket-target", "take profit");
    } catch {
      // A half-typed price counts as not set yet.
    }
    autoChecks = autoChecklist(entry, stop, target);
    element("ticket-moods")
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.mood === mood),
        ),
      );
    element("ticket-checklist")
      .querySelectorAll<HTMLInputElement>("input")
      .forEach((box) => {
        const id = box.value;
        box.checked =
          id === "stop" || id === "reward"
            ? autoChecks[id]
            : manualChecks.has(id);
      });
    element("checklist-score").textContent =
      `${checklistPassed().length} of ${CHECKLIST.length}`;
  }

  element("ticket-moods").replaceChildren(
    ...MOODS.map((name) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mood-chip";
      button.dataset.mood = name;
      button.textContent = name;
      button.addEventListener("click", () => {
        // A second click clears it.
        mood = mood === name ? null : name;
        render();
      });
      return button;
    }),
  );
  element("ticket-checklist").replaceChildren(
    ...CHECKLIST.map((item) => {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = item.id;
      const automatic = item.id === "stop" || item.id === "reward";
      if (automatic) {
        // Ticked from the stop and target above, so it can't be fudged.
        box.disabled = true;
        label.title = "Ticks itself from the stop and take profit above";
      } else {
        box.addEventListener("change", () => {
          if (box.checked) manualChecks.add(item.id);
          else manualChecks.delete(item.id);
          render();
        });
      }
      label.append(box, item.label, automatic ? " (auto)" : "");
      return label;
    }),
  );

  element<HTMLSelectElement>("ticket-setup").append(
    ...SETUPS.map((setup) => new Option(setup, setup)),
  );

  const quantity = () => Number(input("order-quantity").value);

  function show(target: HTMLElement, text: string, tone = "") {
    target.textContent = text;
    target.className = `order-status ${tone}`;
  }

  // ---------- Placing orders ----------

  /** Places the order, first pausing on a "Take a breath" card if it looks like a revenge trade. */
  async function placeOrder(side: Side) {
    const data = current();
    if (!data) return;
    // Closing a position is never held up; only new risk is.
    if (isOpening(store.account, data.symbol, side)) {
      const price =
        orderType === "limit"
          ? Number(input("limit-price").value) || data.price
          : data.price;
      const warnings = revengeWarnings(
        store.account.trades,
        quantity() * price,
        Date.now(),
      );
      if (warnings.length > 0 && !(await confirmAfterBreath(warnings))) {
        show(status, "Trade cancelled. Nothing was placed.");
        return;
      }
    }
    submitOrder(side);
  }

  function submitOrder(side: Side) {
    const data = current();
    if (!data) return;
    try {
      // A stop, target, and setup belong to trades that open (or add to) a position.
      const opening = isOpening(store.account, data.symbol, side);
      // A limit order's trail is checked from its limit price; either way it
      // restarts from the real fill price when the order fills.
      const entry =
        orderType === "limit"
          ? optionalPrice("limit-price", "limit price")
          : data.price;
      const trail = opening ? ticketTrail() : undefined;
      const plan: ExitPlan = opening
        ? {
            stopLoss: ticketStop(entry, side === "buy"),
            takeProfit: optionalPrice("ticket-target", "take profit"),
            ...(trail ? { trail } : {}),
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
        ...(opening
          ? { mood: mood ?? undefined, checklist: checklistPassed() }
          : {}),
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
          `Limit ${side} placed: ${order.quantity} ${data.symbol} at ${formatMoney(limit)}. It fills if the price ${side === "buy" ? "drops" : "rises"} to it.` +
            (bracketText(order)
              ? ` Bracket: ${bracketText(order)}. When it fills both exits are set, and when one is hit the other is cancelled.`
              : ""),
        );
      }
      for (const id of ["ticket-stop", "ticket-target", "ticket-reason"]) {
        input(id).value = "";
      }
      element<HTMLSelectElement>("ticket-setup").value = "";
      mood = null;
      manualChecks.clear();
      render();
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

  /** The earnings warning above Buy, for a stock reporting within a week. */
  function renderEarnings(symbol: string | undefined) {
    const warning = symbol
      ? earningsWarning(cachedEarnings(symbol), Date.now())
      : null;
    const box = element("ticket-earnings");
    box.hidden = warning === null;
    box.textContent = warning ? `⚠ ${warning}` : "";
  }

  function render() {
    const data = current();
    const { account, prices } = store;
    const held = data ? account.positions[data.symbol] : undefined;

    renderEarnings(data?.symbol);
    if (data) {
      // Cached for 30 minutes, so this asks the server only now and then.
      const symbol = data.symbol;
      void loadEarnings([symbol]).then(() => {
        if (current()?.symbol === symbol) renderEarnings(symbol);
      });
    }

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
          stopLoss: ticketStop(entry),
          takeProfit: optionalPrice("ticket-target", "take profit"),
        });
      }
    } catch {
      // A half-typed price; say nothing until it's a number.
    }
    element("ticket-risk").textContent = planText;
    renderStopNote(entry);
    renderSize(entry);
    renderMoodAndChecklist(entry);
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
    // Short selling is Advanced only; Beginner shows Sell once you own shares.
    element("sell-button").hidden =
      tierLocked("advanced") && !(held && held.quantity > 0);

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
      element("plan-risk").textContent =
        riskReward(held.averageCost, held.quantity, held).replace(
          "Risking",
          "From your average cost: risking",
        ) +
        (held.trail
          ? `. The stop trails ${trailText(held.trail)} behind the ${held.quantity > 0 ? "high" : "low"}; drag it or type a new stop to fix it in place.`
          : "");
    }

    // Chart lines for this symbol
    const lines: OrderLine[] = [];
    if (held?.stopLoss !== undefined) {
      lines.push({
        id: "stop",
        price: held.stopLoss,
        color: STOP_COLOR,
        title: held.trail ? `Trail ${trailText(held.trail)}` : "Stop",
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
      // A bracket's exits, where they'll be once it fills (a trail starts from the fill).
      if (order.stopLoss !== undefined && !order.trail) {
        lines.push({
          id: `${order.id}-stop`,
          price: order.stopLoss,
          color: STOP_COLOR,
          title: "Stop (on fill)",
          fixed: true,
        });
      }
      if (order.takeProfit !== undefined) {
        lines.push({
          id: `${order.id}-target`,
          price: order.takeProfit,
          color: TARGET_COLOR,
          title: "Target (on fill)",
          fixed: true,
        });
      }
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
          cell(bracketText(order) ?? "—", bracketText(order) ? "" : "muted"),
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

  /** The latest size the calculator suggested, for the Use button. */
  let suggested: PositionSize | null = null;

  /** The "Risk per trade" line: shares that would lose the chosen % at the stop. */
  function renderSize(entry: number | undefined) {
    const { account, prices } = store;
    const accountValue = equity(account, prices);
    const percent = Number(input("risk-percent").value);
    const budget = `${percent}% of ${formatMoney(accountValue)} = ${formatMoney((accountValue * percent) / 100)}`;
    const result = element("size-result");
    let stop: number | undefined;
    try {
      stop = ticketStop(entry);
    } catch {
      stop = undefined;
    }
    const size =
      stop === undefined
        ? `${budget}. Set a stop loss to size the trade.`
        : sizePosition({
            accountValue,
            riskPercent: percent,
            entry: entry ?? 0,
            stop,
            available: buyingPower(account),
          });
    suggested = typeof size === "string" ? null : size;
    element("size-use").hidden = suggested === null;
    if (typeof size === "string") {
      result.textContent = size;
      result.classList.add("muted");
      return;
    }
    result.classList.remove("muted");
    result.textContent =
      `→ ${size.shares} shares (stop ${formatMoney(size.riskPerShare)} away), ` +
      `risking ${formatMoney(size.riskAtStop)}` +
      (size.limitedByCash
        ? `. Capped by your cash; the full size would risk ${formatMoney(size.riskBudget)}.`
        : ".");
    element("size-use").setAttribute("aria-label", `Use ${size.shares} shares`);
  }

  function showTab(tab: "positions" | "orders" | "alerts" | "news" | "about") {
    for (const name of ["positions", "orders", "alerts", "news", "about"]) {
      element(`tab-${name}`).setAttribute(
        "aria-selected",
        String(tab === name),
      );
      element(name === "about" ? "about-panel" : `${name}-body`).hidden =
        tab !== name;
    }
  }

  // ---------- Beginner levels ----------

  /** Hidden choices go back to the plain ones, so a locked feature can't stay in effect. */
  window.addEventListener(UNLOCKS_EVENT, () => {
    if (tierLocked(2) && orderType === "limit") setOrderType("market");
    if (tierLocked(3) && stopKind !== "price") setStopKind("price");
    if (
      (tierLocked(2) &&
        element("tab-orders").getAttribute("aria-selected") === "true") ||
      (tierLocked(2) &&
        element("tab-news").getAttribute("aria-selected") === "true") ||
      (tierLocked(2) &&
        element("tab-about").getAttribute("aria-selected") === "true") ||
      (tierLocked(3) &&
        element("tab-alerts").getAttribute("aria-selected") === "true")
    ) {
      showTab("positions");
    }
    // Beginners see the stop loss box without opening anything.
    if (tierLocked(3)) element<HTMLDetailsElement>("ticket-plan").open = true;
    render();
  });

  // ---------- Wiring ----------

  element("buy-button").addEventListener("click", () => void placeOrder("buy"));
  element("sell-button").addEventListener(
    "click",
    () => void placeOrder("sell"),
  );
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
        element(
          term === "orderType"
            ? "order-type-row"
            : term === "positionSize"
              ? "size-calc"
              : "ticket-plan-row",
        ),
    );
  }
  element("order-type-row").append(explain("Market or Limit", "orderType"));
  element("ticket-stop-name").append(explain("a stop loss", "stopLoss"));
  element("ticket-target-name").append(explain("take profit", "takeProfit"));
  element("size-name").append(explain("risk per trade", "positionSize"));
  input("risk-percent").value = String(loadRiskPercent());
  input("risk-percent").addEventListener("input", () => {
    const percent = Number(input("risk-percent").value);
    if (percent > 0 && percent <= 100) {
      try {
        localStorage.setItem(RISK_KEY, String(percent));
      } catch {
        // Without storage, the choice lasts until the page closes.
      }
    }
    render();
  });
  element("size-use").addEventListener("click", () => {
    if (!suggested) return;
    input("order-quantity").value = String(suggested.shares);
    render();
  });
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
  document
    .querySelectorAll<HTMLButtonElement>("[data-stop-kind]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        setStopKind(button.dataset.stopKind as typeof stopKind),
      ),
    );
  element("tab-positions").addEventListener("click", () =>
    showTab("positions"),
  );
  element("tab-orders").addEventListener("click", () => showTab("orders"));
  element("tab-alerts").addEventListener("click", () => showTab("alerts"));
  element("tab-news").addEventListener("click", () => showTab("news"));
  element("tab-about").addEventListener("click", () => showTab("about"));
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
