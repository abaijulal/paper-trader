export const STARTING_CASH = 100_000;
const STORAGE_KEY = "paper-account-v1";

export type Side = "buy" | "sell";

export interface Position {
  symbol: string;
  quantity: number;
  averageCost: number;
}

export interface Trade {
  id: string;
  /** Milliseconds since 1970. */
  time: number;
  symbol: string;
  side: Side;
  quantity: number;
  price: number;
  /** Profit or loss locked in by a sell; absent for buys. */
  realizedPnl?: number;
}

export interface Account {
  cash: number;
  positions: Record<string, Position>;
  /** Newest first. */
  trades: Trade[];
}

export interface Order {
  symbol: string;
  side: Side;
  quantity: number;
}

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export function newAccount(): Account {
  return { cash: STARTING_CASH, positions: {}, trades: [] };
}

const roundCents = (amount: number) => Math.round(amount * 100) / 100;

/** Fills a market order at `price`, returning the updated account. Throws with a reason it can't fill. */
export function placeMarketOrder(
  account: Account,
  order: Order,
  price: number,
  time: number,
): Account {
  const { symbol, side, quantity } = order;
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Enter a whole number of shares, 1 or more.");
  }
  if (!(price > 0)) {
    throw new Error("No live price yet. Wait a moment and try again.");
  }

  const held = account.positions[symbol];
  const positions = { ...account.positions };
  const trade: Trade = {
    id: `${time}-${account.trades.length}`,
    time,
    symbol,
    side,
    quantity,
    price,
  };
  const cost = roundCents(quantity * price);
  let cash: number;

  if (side === "buy") {
    if (cost > account.cash) {
      throw new Error(
        `Not enough cash: ${quantity} × ${price.toFixed(2)} costs more than you have.`,
      );
    }
    const totalQuantity = (held?.quantity ?? 0) + quantity;
    const totalCost =
      (held ? held.quantity * held.averageCost : 0) + quantity * price;
    positions[symbol] = {
      symbol,
      quantity: totalQuantity,
      averageCost: totalCost / totalQuantity,
    };
    cash = roundCents(account.cash - cost);
  } else {
    if (!held || held.quantity < quantity) {
      throw new Error(
        `You only own ${held?.quantity ?? 0} share${held?.quantity === 1 ? "" : "s"} of ${symbol}.`,
      );
    }
    trade.realizedPnl = roundCents((price - held.averageCost) * quantity);
    if (held.quantity === quantity) {
      delete positions[symbol];
    } else {
      positions[symbol] = { ...held, quantity: held.quantity - quantity };
    }
    cash = roundCents(account.cash + cost);
  }

  return { cash, positions, trades: [trade, ...account.trades] };
}

export function unrealizedPnl(position: Position, price: number): number {
  return (price - position.averageCost) * position.quantity;
}

export function realizedPnl(account: Account): number {
  return account.trades.reduce(
    (total, trade) => total + (trade.realizedPnl ?? 0),
    0,
  );
}

/** Cash plus every position at its latest price (or its cost, if no price is known yet). */
export function equity(
  account: Account,
  prices: Record<string, number>,
): number {
  return Object.values(account.positions).reduce(
    (total, position) =>
      total +
      position.quantity * (prices[position.symbol] ?? position.averageCost),
    account.cash,
  );
}

export interface TradeFilter {
  symbol: string;
  side: "all" | "buy" | "sell";
}

export function filterTrades(trades: Trade[], filter: TradeFilter): Trade[] {
  return trades.filter(
    (trade) =>
      (filter.symbol === "all" || trade.symbol === filter.symbol) &&
      (filter.side === "all" || trade.side === filter.side),
  );
}

export function loadAccount(storage: KeyValueStorage): Account {
  try {
    const saved = JSON.parse(
      storage.getItem(STORAGE_KEY) ?? "null",
    ) as Account | null;
    if (
      saved &&
      typeof saved.cash === "number" &&
      typeof saved.positions === "object" &&
      Array.isArray(saved.trades)
    ) {
      return saved;
    }
  } catch {
    // A damaged save falls through to a fresh account rather than breaking the app.
  }
  return newAccount();
}

export function saveAccount(storage: KeyValueStorage, account: Account): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(account));
}
