import { formatMoney } from "./format";
import {
  type Account,
  type ExitPlan,
  type Order,
  type PendingOrder,
  placeMarketOrder,
} from "./portfolio";

/** The setups offered when buying, so Analysis can compare how each works for you. */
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

/** Throws if a long position's stop isn't below `price` or its target isn't above it. */
export function checkExitPlan(price: number, plan: ExitPlan): void {
  if (plan.stopLoss !== undefined) {
    if (!(plan.stopLoss > 0))
      throw new Error("The stop loss must be a price above $0.");
    if (plan.stopLoss >= price) {
      throw new Error(
        `Put the stop loss below the price (${formatMoney(price)}).`,
      );
    }
  }
  if (plan.takeProfit !== undefined && plan.takeProfit <= price) {
    throw new Error(
      `Put the take profit above the price (${formatMoney(price)}).`,
    );
  }
}

/** Sets (or clears, with undefined values) the stop and target on a position. */
export function setExitPlan(
  account: Account,
  symbol: string,
  plan: ExitPlan,
  price: number,
): Account {
  const position = account.positions[symbol];
  if (!position) throw new Error(`You don't own any ${symbol}.`);
  checkExitPlan(price, plan);
  const { stopLoss: _stop, takeProfit: _target, ...rest } = position;
  const updated = { ...rest };
  if (plan.stopLoss !== undefined)
    Object.assign(updated, { stopLoss: plan.stopLoss });
  if (plan.takeProfit !== undefined) {
    Object.assign(updated, { takeProfit: plan.takeProfit });
  }
  return { ...account, positions: { ...account.positions, [symbol]: updated } };
}

function pendingTotals(account: Account, symbol: string, ignoreId?: string) {
  const others = account.orders.filter((order) => order.id !== ignoreId);
  return {
    buyCash: others
      .filter((order) => order.side === "buy")
      .reduce((sum, order) => sum + order.quantity * order.limitPrice, 0),
    sellShares: others
      .filter((order) => order.side === "sell" && order.symbol === symbol)
      .reduce((sum, order) => sum + order.quantity, 0),
  };
}

function checkLimit(
  account: Account,
  order: Order,
  limitPrice: number,
  ignoreId?: string,
) {
  if (!Number.isInteger(order.quantity) || order.quantity <= 0) {
    throw new Error("Enter a whole number of shares, 1 or more.");
  }
  if (!(limitPrice > 0)) throw new Error("Enter a limit price above $0.");
  const pending = pendingTotals(account, order.symbol, ignoreId);
  if (order.side === "buy") {
    if (order.quantity * limitPrice + pending.buyCash > account.cash) {
      throw new Error(
        pending.buyCash > 0
          ? "Not enough cash for this order on top of your other open buy orders."
          : "Not enough cash for this order.",
      );
    }
    checkExitPlan(limitPrice, order);
  } else {
    const owned = account.positions[order.symbol]?.quantity ?? 0;
    if (order.quantity + pending.sellShares > owned) {
      throw new Error(
        `You own ${owned} ${order.symbol}${pending.sellShares ? ` and already have sell orders for ${pending.sellShares}` : ""}.`,
      );
    }
  }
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
      current = placeMarketOrder(
        current,
        { ...rest, trigger: "limit" },
        price,
        time,
      );
      events.push({
        message: `Limit ${order.side} filled: ${order.quantity} ${order.symbol} at ${formatMoney(price)}.`,
        tone: order.side === "buy" ? "up" : "down",
      });
    } catch (error) {
      events.push({
        message: `Limit ${order.side} for ${order.symbol} cancelled: ${(error as Error).message}`,
        tone: "neutral",
      });
    }
  }

  for (const position of Object.values(current.positions)) {
    const price = prices[position.symbol];
    if (price === undefined) continue;
    const trigger =
      position.stopLoss !== undefined && price <= position.stopLoss
        ? "stop"
        : position.takeProfit !== undefined && price >= position.takeProfit
          ? "target"
          : null;
    if (!trigger) continue;
    current = placeMarketOrder(
      current,
      {
        symbol: position.symbol,
        side: "sell",
        quantity: position.quantity,
        trigger,
      },
      price,
      time,
    );
    const pnl = current.trades[0].realizedPnl ?? 0;
    events.push({
      message: `${trigger === "stop" ? "Stop loss" : "Take profit"} hit: sold ${position.quantity} ${position.symbol} at ${formatMoney(price)} (${pnl >= 0 ? "+" : "−"}${formatMoney(Math.abs(pnl))}).`,
      tone: pnl >= 0 ? "up" : "down",
    });
    // Sell orders for shares that were just sold can never fill.
    const stale = current.orders.filter(
      (order) => order.side === "sell" && order.symbol === position.symbol,
    );
    if (stale.length > 0) {
      current = {
        ...current,
        orders: current.orders.filter((order) => !stale.includes(order)),
      };
      events.push({
        message: `Cancelled your sell limit on ${position.symbol}: the position is closed.`,
        tone: "neutral",
      });
    }
  }

  return { account: current, events };
}
