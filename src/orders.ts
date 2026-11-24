import { formatMoney } from "./format";
import {
  type Account,
  buyingPower,
  type ExitPlan,
  isOpening,
  type Order,
  type PendingOrder,
  placeMarketOrder,
  type Position,
  trailingStop,
  trailText,
} from "./portfolio";

/** The setups offered when opening a trade, so Analysis can compare how each works for you. */
export const SETUPS = [
  "Breakout",
  "Pullback / dip buy",
  "Fib retracement bounce",
  "RSI oversold bounce",
  "Moving-average cross",
  "MACD cross",
  "Momentum / news",
  "Other",
];

/** How you might feel opening a trade, so Analysis can show which moods make money. */
export const MOODS = [
  "Confident",
  "Calm",
  "Nervous",
  "FOMO",
  "Bored",
  "Revenge",
];

/** The pre-trade checklist. Stop and reward are ticked from the ticket; the others by you. */
export const CHECKLIST = [
  { id: "trend", label: "The trend agrees with my trade" },
  { id: "stop", label: "Stop loss is set" },
  { id: "reward", label: "Reward is at least 2× the risk" },
  { id: "calm", label: "I'm calm, not chasing a loss" },
] as const;

export type ChecklistId = (typeof CHECKLIST)[number]["id"];

export type Direction = "long" | "short";

/**
 * Throws unless the stop is on the losing side of `price` and the target on the winning side:
 * below and above for a long, above and below for a short.
 */
export function checkExitPlan(
  price: number,
  plan: ExitPlan,
  direction: Direction = "long",
): void {
  const long = direction === "long";
  const where = (side: "below" | "above") =>
    `${side} the price (${formatMoney(price)})`;
  if (plan.trail) {
    const { amount, unit } = plan.trail;
    if (!(amount > 0)) {
      throw new Error(
        unit === "%"
          ? "Enter how far the stop trails as a percent, like 2."
          : "Enter how far the stop trails in dollars, like 0.50.",
      );
    }
    if (unit === "%" ? amount >= 50 : long && amount >= price) {
      throw new Error(
        unit === "%"
          ? "Keep the trail under 50% of the price."
          : `Keep the trail under the price (${formatMoney(price)}).`,
      );
    }
  }
  if (plan.stopLoss !== undefined) {
    if (!(plan.stopLoss > 0)) {
      throw new Error("The stop loss must be a price above $0.");
    }
    if (long ? plan.stopLoss >= price : plan.stopLoss <= price) {
      throw new Error(
        `Put the stop loss ${where(long ? "below" : "above")}${long ? "" : " for a short"}.`,
      );
    }
  }
  if (plan.takeProfit !== undefined) {
    if (long ? plan.takeProfit <= price : plan.takeProfit >= price) {
      throw new Error(
        `Put the take profit ${where(long ? "above" : "below")}${long ? "" : " for a short"}.`,
      );
    }
  }
}

/**
 * Sets (or clears, with undefined values) the stop and target on a position.
 * A trailing stop keeps trailing while the stop stays where it was (say, only
 * the target moved); a stop moved by hand becomes a fixed stop.
 */
export function setExitPlan(
  account: Account,
  symbol: string,
  plan: ExitPlan,
  price: number,
): Account {
  const position = account.positions[symbol];
  if (!position) throw new Error(`You have no ${symbol} position.`);
  checkExitPlan(price, plan, position.quantity > 0 ? "long" : "short");
  const {
    stopLoss: _stop,
    takeProfit: _target,
    trail: _trail,
    ...rest
  } = position;
  const updated: Position = { ...rest };
  if (plan.stopLoss !== undefined) updated.stopLoss = plan.stopLoss;
  if (plan.takeProfit !== undefined) updated.takeProfit = plan.takeProfit;
  const trail =
    plan.trail ??
    (plan.stopLoss !== undefined && plan.stopLoss === position.stopLoss
      ? position.trail
      : undefined);
  if (trail) updated.trail = trail;
  return { ...account, positions: { ...account.positions, [symbol]: updated } };
}

/**
 * Moves a trailing stop up behind a long (down above a short) when the price
 * makes a new best; never back. Other positions come back unchanged.
 */
export function followPrice(position: Position, price: number): Position {
  if (!position.trail || position.stopLoss === undefined) return position;
  const long = position.quantity > 0;
  const next = trailingStop(price, position.trail, long);
  const better = long ? next > position.stopLoss : next < position.stopLoss;
  return better ? { ...position, stopLoss: next } : position;
}

function checkLimit(
  account: Account,
  order: Order,
  limitPrice: number,
  ignoreId?: string,
) {
  const { symbol, side, quantity } = order;
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Enter a whole number of shares, 1 or more.");
  }
  if (!(limitPrice > 0)) throw new Error("Enter a limit price above $0.");
  const others = account.orders.filter((pending) => pending.id !== ignoreId);
  const owned = account.positions[symbol]?.quantity ?? 0;
  const pendingShares = others
    .filter((pending) => pending.symbol === symbol && pending.side === side)
    .reduce((sum, pending) => sum + pending.quantity, 0);
  const already = pendingShares
    ? ` and already have ${side} orders for ${pendingShares}`
    : "";

  if (side === "sell" && owned > 0) {
    if (quantity + pendingShares > owned) {
      throw new Error(
        `You own ${owned} ${symbol}${already}. Sell up to that; short separately once it's sold.`,
      );
    }
    return;
  }
  if (side === "buy" && owned < 0) {
    if (quantity + pendingShares > -owned) {
      throw new Error(
        `You're short ${-owned} ${symbol}${already}. Cover up to that; buy more separately.`,
      );
    }
    return;
  }
  // Opening a long or short: it needs buying power, counting other opening orders.
  const committed = others
    .filter((pending) => isOpening(account, pending.symbol, pending.side))
    .reduce((sum, pending) => sum + pending.quantity * pending.limitPrice, 0);
  if (quantity * limitPrice + committed > buyingPower(account)) {
    throw new Error(
      committed > 0
        ? "Not enough cash for this order on top of your other open orders."
        : "Not enough cash for this order.",
    );
  }
  checkExitPlan(limitPrice, order, side === "buy" ? "long" : "short");
}

/** Queues a limit order: a buy fills at or below `limitPrice`, a sell at or above it. */
export function placeLimitOrder(
  account: Account,
  order: Order,
  limitPrice: number,
  time: number,
): Account {
  checkLimit(account, order, limitPrice);
  const pending: PendingOrder = {
    ...order,
    id: `order-${time}-${account.orders.length}`,
    limitPrice,
    createdAt: time,
  };
  return { ...account, orders: [...account.orders, pending] };
}

export function cancelOrder(account: Account, id: string): Account {
  return {
    ...account,
    orders: account.orders.filter((order) => order.id !== id),
  };
}

/** Changes a pending order's limit price (for example by dragging its line on the chart). */
export function moveOrder(
  account: Account,
  id: string,
  limitPrice: number,
): Account {
  const order = account.orders.find((pending) => pending.id === id);
  if (!order) throw new Error("That order is no longer open.");
  checkLimit(account, order, limitPrice, id);
  return {
    ...account,
    orders: account.orders.map((pending) =>
      pending.id === id ? { ...pending, limitPrice } : pending,
    ),
  };
}

export interface OrderEvent {
  /** The stock it's about, so a notification can open it. */
  symbol: string;
  message: string;
  tone: "up" | "down" | "neutral";
}

/**
 * Fills limit orders, stops, and targets that `prices` has reached.
 * Fills happen at the current price, which may be past the order's price after a jump, as in real markets.
 */
export function processOrders(
  account: Account,
  prices: Record<string, number>,
  time: number,
): { account: Account; events: OrderEvent[] } {
  const events: OrderEvent[] = [];
  let current = account;

  for (const order of account.orders) {
    const price = prices[order.symbol];
    if (price === undefined) continue;
    const reached =
      order.side === "buy"
        ? price <= order.limitPrice
        : price >= order.limitPrice;
    if (!reached) continue;
    current = {
      ...current,
      orders: current.orders.filter((o) => o.id !== order.id),
    };
    try {
      const {
        id: _id,
        limitPrice: _limit,
        createdAt: _created,
        ...rest
      } = order;
      const opening = isOpening(current, order.symbol, order.side);
      current = placeMarketOrder(
        current,
        { ...rest, trigger: "limit" },
        price,
        time,
      );
      const exits = bracketText(current.positions[order.symbol] ?? {});
      events.push({
        symbol: order.symbol,
        message: `Limit ${order.side} filled: ${order.quantity} ${order.symbol} at ${formatMoney(price)}.${exits && opening ? ` Bracket set: ${exits.toLowerCase()}.` : ""}`,
        tone: order.side === "buy" ? "up" : "down",
      });
    } catch (error) {
      events.push({
        symbol: order.symbol,
        message: `Limit ${order.side} for ${order.symbol} cancelled: ${(error as Error).message}`,
        tone: "neutral",
      });
    }
  }

  for (const held of Object.values(current.positions)) {
    const price = prices[held.symbol];
    if (price === undefined) continue;
    const long = held.quantity > 0;
    const position = followPrice(held, price);
    if (position !== held) {
      current = {
        ...current,
        positions: { ...current.positions, [held.symbol]: position },
      };
    }
    const shares = Math.abs(position.quantity);
    const stopHit =
      position.stopLoss !== undefined &&
      (long ? price <= position.stopLoss : price >= position.stopLoss);
    const targetHit =
      position.takeProfit !== undefined &&
      (long ? price >= position.takeProfit : price <= position.takeProfit);
    const trigger = stopHit ? "stop" : targetHit ? "target" : null;
    if (!trigger) continue;
    const closingSide = long ? "sell" : "buy";
    current = placeMarketOrder(
      current,
      { symbol: position.symbol, side: closingSide, quantity: shares, trigger },
      price,
      time,
    );
    const pnl = current.trades[0].realizedPnl ?? 0;
    // A bracket's other exit goes with the position.
    const other =
      trigger === "stop"
        ? position.takeProfit !== undefined && " Your target is cancelled."
        : position.stopLoss !== undefined && " Your stop is cancelled.";
    events.push({
      symbol: position.symbol,
      message: `${trigger === "stop" ? (position.trail ? "Trailing stop" : "Stop loss") : "Take profit"} hit: ${long ? "sold" : "bought back"} ${shares} ${position.symbol} at ${formatMoney(price)} (${pnl >= 0 ? "+" : "−"}${formatMoney(Math.abs(pnl))}).${other || ""}`,
      tone: pnl >= 0 ? "up" : "down",
    });
    // Orders to close shares that were just closed can never fill.
    const stale = current.orders.filter(
      (order) => order.side === closingSide && order.symbol === position.symbol,
    );
    if (stale.length > 0) {
      current = {
        ...current,
        orders: current.orders.filter((order) => !stale.includes(order)),
      };
      events.push({
        symbol: position.symbol,
        message: `Cancelled your ${closingSide} limit on ${position.symbol}: the position is closed.`,
        tone: "neutral",
      });
    }
  }

  return { account: current, events };
}

/**
 * The checklist items the ticket can tick by itself: a stop on the losing
 * side of the price, and a target at least twice as far as the stop.
 */
export function autoChecklist(
  entry: number | undefined,
  stop: number | undefined,
  target: number | undefined,
): { stop: boolean; reward: boolean } {
  if (!entry || stop === undefined) return { stop: false, reward: false };
  const long = stop < entry;
  const risk = Math.abs(entry - stop);
  const reward =
    target !== undefined && risk > 0 && (long ? target > entry : target < entry)
      ? Math.abs(target - entry) / risk >= 2
      : false;
  return { stop: risk > 0, reward };
}

/**
 * "Stop $755.00 · Target $770.00" (or "Trail $0.50 · …") for an order's or
 * position's exits, or null when it has none. A limit order with exits is a
 * bracket: when it fills, both exits are set, and when one fires the
 * position closes, so the other is cancelled with it.
 */
export function bracketText(plan: ExitPlan): string | null {
  const parts = [
    plan.trail
      ? `Trail ${trailText(plan.trail)}`
      : plan.stopLoss !== undefined
        ? `Stop ${formatMoney(plan.stopLoss)}`
        : null,
    plan.takeProfit !== undefined
      ? `Target ${formatMoney(plan.takeProfit)}`
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(" · ") : null;
}
