import type { OptionType } from "../server/blackScholes";
import { formatExpiration, hasExpired } from "../server/optionDates";

export const STARTING_CASH = 100_000;
/** One option contract covers 100 shares. */
export const CONTRACT_SIZE = 100;
const STORAGE_KEY = "paper-account-v1";

export type Side = "buy" | "sell";

/** How far a trailing stop stays behind the best price: dollars, or a percent of the price. */
export interface Trail {
  amount: number;
  unit: "$" | "%";
}

/** Where to get out automatically: sell everything if price falls to the stop or rises to the target. */
export interface ExitPlan {
  stopLoss?: number;
  takeProfit?: number;
  /** When set, the stop follows the price: up behind a long, down above a short, never back. */
  trail?: Trail;
}

/** The stop a trail puts behind (long) or above (short) `price`. */
export function trailingStop(
  price: number,
  trail: Trail,
  long: boolean,
): number {
  const gap = trail.unit === "%" ? (price * trail.amount) / 100 : trail.amount;
  return roundCents(long ? price - gap : price + gap);
}

/** "$0.50" or "2%", for labels. */
export function trailText(trail: Trail): string {
  return trail.unit === "%"
    ? `${trail.amount}%`
    : `$${trail.amount.toFixed(2)}`;
}

export interface Position extends ExitPlan {
  symbol: string;
  quantity: number;
  averageCost: number;
}

/** What filled a trade automatically; manual trades have none. */
export type Trigger = "limit" | "stop" | "target";

export interface OptionContract {
  /** The standard contract name, e.g. AAPL261030C00350000. */
  contractSymbol: string;
  type: OptionType;
  strike: number;
  /** Seconds since 1970, midnight UTC of the expiration date. */
  expiration: number;
}

export interface OptionPosition extends OptionContract {
  underlying: string;
  /** Contracts held. */
  quantity: number;
  /** Premium paid per share (the quoted option price). */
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
  /** Set for option trades; then `symbol` is the stock and `quantity` counts contracts. */
  contract?: OptionContract;
  /** Set when the app made the trade itself, such as an option expiring. */
  note?: string;
  /** The kind of setup the trader saw, chosen when buying (e.g. "Breakout"). */
  setup?: string;
  /** The trader's own one-line reason for the trade. */
  reason?: string;
  /** How the trader felt when opening it (e.g. "FOMO"). */
  mood?: string;
  /** Ids of the pre-trade checklist items that were true when opening it. */
  checklist?: string[];
  trigger?: Trigger;
  /** The exit plan in force: set by a buy, or held by the position when it was sold. */
  stopLoss?: number;
  takeProfit?: number;
  trail?: Trail;
}

/** A limit order waiting for the price to reach `limitPrice`. */
export interface PendingOrder extends Order {
  id: string;
  limitPrice: number;
  /** Milliseconds since 1970. */
  createdAt: number;
}

export interface Account {
  cash: number;
  positions: Record<string, Position>;
  /** Option positions by contract symbol. */
  options: Record<string, OptionPosition>;
  /** Newest first. */
  trades: Trade[];
  /** Limit orders not yet filled, oldest first. */
  orders: PendingOrder[];
}

export interface Order extends ExitPlan {
  symbol: string;
  side: Side;
  quantity: number;
  setup?: string;
  reason?: string;
  mood?: string;
  checklist?: string[];
  trigger?: Trigger;
}

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export function newAccount(): Account {
  return {
    cash: STARTING_CASH,
    positions: {},
    options: {},
    trades: [],
    orders: [],
  };
}

const roundCents = (amount: number) => Math.round(amount * 100) / 100;

interface Holding {
  quantity: number;
  averageCost: number;
}

interface Fill {
  cash: number;
  /** What's left of the holding after the fill, or null if it's closed. */
  holding: Holding | null;
  realizedPnl?: number;
}

/**
 * The shared rules for buying and selling shares or contracts: enough cash to buy,
 * enough held to sell, average cost on buys, and locked-in profit on sells.
 */
function fill(
  cash: number,
  held: Holding | undefined,
  side: Side,
  quantity: number,
  price: number,
  multiplier: number,
  units: { one: string; many: string; of: string },
  allowZeroPrice = false,
): Fill {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error(`Enter a whole number of ${units.many}, 1 or more.`);
  }
  if (!(price > 0) && !(allowZeroPrice && price === 0)) {
    throw new Error("No live price yet. Wait a moment and try again.");
  }
  const total = roundCents(quantity * price * multiplier);
  if (side === "buy") {
    if (total > cash) {
      throw new Error(
        `Not enough cash: that costs ${total.toFixed(2)} and you have ${cash.toFixed(2)}.`,
      );
    }
    const quantityAfter = (held?.quantity ?? 0) + quantity;
    const costAfter =
      (held ? held.quantity * held.averageCost : 0) + quantity * price;
    return {
      cash: roundCents(cash - total),
      holding: {
        quantity: quantityAfter,
        averageCost: costAfter / quantityAfter,
      },
    };
  }
  if (!held || held.quantity < quantity) {
    const owned = held?.quantity ?? 0;
    throw new Error(
      `You only own ${owned} ${owned === 1 ? units.one : units.many} of ${units.of}.`,
    );
  }
  return {
    cash: roundCents(cash + total),
    holding:
      held.quantity === quantity
        ? null
        : { ...held, quantity: held.quantity - quantity },
    realizedPnl: roundCents((price - held.averageCost) * quantity * multiplier),
  };
}

/** Drops keys whose value is undefined or empty, so saved trades stay small. */
function withoutEmpty<T extends object>(fields: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  ) as Partial<T>;
}

/** Cash tied up as collateral for short positions: their value when shorted. */
export function shortCollateral(account: Account): number {
  return Object.values(account.positions)
    .filter((position) => position.quantity < 0)
    .reduce(
      (total, position) => total - position.quantity * position.averageCost,
      0,
    );
}

/**
 * Cash free to open new positions. Shorting adds the sale's proceeds to cash, but both
 * those proceeds and an equal amount of collateral are set aside until the short is covered.
 */
export function buyingPower(account: Account): number {
  return roundCents(account.cash - 2 * shortCollateral(account));
}

/** Whether an order adds to the position (or starts one) rather than closing it. */
export function isOpening(
  account: Account,
  symbol: string,
  side: Side,
): boolean {
  const current = account.positions[symbol]?.quantity ?? 0;
  return current === 0 || (side === "buy" ? current > 0 : current < 0);
}

/**
 * Fills a market order at `price`, returning the updated account. Throws with a reason it can't fill.
 * Positions can be long (positive quantity) or short (negative): selling stock you don't own
 * shorts it, and buying a stock you're short covers it.
 */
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
  const current = held?.quantity ?? 0;
  const after = current + (side === "buy" ? quantity : -quantity);
  if (current > 0 && after < 0) {
    throw new Error(
      `You own ${current} ${symbol}. Sell those first, then short.`,
    );
  }
  if (current < 0 && after > 0) {
    throw new Error(
      `You're short ${-current} ${symbol}. Buy ${-current} to cover first, then buy more.`,
    );
  }

  const value = roundCents(quantity * price);
  const opening = isOpening(account, symbol, side);
  let averageCost = held?.averageCost ?? price;
  let realized: number | undefined;
  if (opening) {
    const available = buyingPower(account);
    if (value > available) {
      throw new Error(
        side === "buy"
          ? `Not enough cash: that costs ${value.toFixed(2)} and you have ${available.toFixed(2)} available.`
          : `Not enough cash to short: shorting sets aside cash equal to the shares' value (${value.toFixed(2)}), and you have ${available.toFixed(2)} available.`,
      );
    }
    averageCost =
      (Math.abs(current) * averageCost + quantity * price) /
      (Math.abs(current) + quantity);
  } else {
    // Closing: a long profits when price rose, a short when it fell.
    realized = roundCents(
      (price - averageCost) * quantity * (current > 0 ? 1 : -1),
    );
  }
  const cash = roundCents(account.cash + (side === "buy" ? -value : value));

  const positions = { ...account.positions };
  // An opening order may set a new exit plan; otherwise the position keeps the one it had.
  // A trailing stop starts from the fill price, which for a limit order is
  // only known now.
  const plan: ExitPlan =
    opening &&
    (order.stopLoss !== undefined ||
      order.takeProfit !== undefined ||
      order.trail !== undefined)
      ? withoutEmpty({
          stopLoss: order.trail
            ? trailingStop(price, order.trail, side === "buy")
            : order.stopLoss,
          takeProfit: order.takeProfit,
          trail: order.trail,
        })
      : withoutEmpty({
          stopLoss: held?.stopLoss,
          takeProfit: held?.takeProfit,
          trail: held?.trail,
        });
  if (after !== 0) {
    positions[symbol] = { symbol, quantity: after, averageCost, ...plan };
  } else {
    delete positions[symbol];
  }
  const trade: Trade = {
    id: `${time}-${account.trades.length}`,
    time,
    symbol,
    side,
    quantity,
    price,
    ...plan,
    ...withoutEmpty({
      setup: opening ? order.setup : undefined,
      reason: order.reason,
      mood: opening ? order.mood : undefined,
      checklist: opening ? order.checklist : undefined,
      trigger: order.trigger,
    }),
  };
  if (realized !== undefined) trade.realizedPnl = realized;
  return { ...account, cash, positions, trades: [trade, ...account.trades] };
}

export interface OptionOrder {
  underlying: string;
  contract: OptionContract;
  side: Side;
  /** Contracts. */
  quantity: number;
}

/**
 * Buys to open or sells to close option contracts at `premium` per share (× 100 per contract).
 * `settlement` marks a close the app made at expiration, which may be at $0.
 */
export function placeOptionOrder(
  account: Account,
  order: OptionOrder,
  premium: number,
  time: number,
  settlement?: string,
): Account {
  const { underlying, contract, side, quantity } = order;
  const key = contract.contractSymbol;
  const result = fill(
    account.cash,
    account.options[key],
    side,
    quantity,
    premium,
    CONTRACT_SIZE,
    {
      one: "contract",
      many: "contracts",
      of: contractLabel(underlying, contract),
    },
    settlement !== undefined,
  );
  const options = { ...account.options };
  if (result.holding) {
    options[key] = { ...contract, underlying, ...result.holding };
  } else {
    delete options[key];
  }
  const trade: Trade = {
    id: `${time}-${account.trades.length}`,
    time,
    symbol: underlying,
    side,
    quantity,
    price: premium,
    contract,
  };
  if (result.realizedPnl !== undefined) trade.realizedPnl = result.realizedPnl;
  if (settlement) trade.note = settlement;
  return {
    ...account,
    cash: result.cash,
    options,
    trades: [trade, ...account.trades],
  };
}

/** What an option is worth at expiration: how far in the money it finished. */
export function intrinsicValue(
  contract: Pick<OptionContract, "type" | "strike">,
  stockPrice: number,
): number {
  return contract.type === "call"
    ? Math.max(0, stockPrice - contract.strike)
    : Math.max(0, contract.strike - stockPrice);
}

/**
 * Closes every expired option at its intrinsic value (worthless if out of the money).
 * Options whose stock price isn't known yet are left for a later call.
 */
export function settleExpiredOptions(
  account: Account,
  stockPrices: Record<string, number>,
  nowSeconds: number,
): Account {
  let settled = account;
  for (const position of Object.values(account.options)) {
    const stockPrice = stockPrices[position.underlying];
    if (
      !hasExpired(position.expiration, nowSeconds) ||
      stockPrice === undefined
    ) {
      continue;
    }
    const value = intrinsicValue(position, stockPrice);
    settled = placeOptionOrder(
      settled,
      {
        underlying: position.underlying,
        contract: position,
        side: "sell",
        quantity: position.quantity,
      },
      value,
      nowSeconds * 1000,
      value > 0 ? "Expired in the money" : "Expired worthless",
    );
  }
  return settled;
}

export function contractLabel(
  underlying: string,
  contract: OptionContract,
): string {
  const strike = Number.isInteger(contract.strike)
    ? String(contract.strike)
    : contract.strike.toFixed(2);
  return `${underlying} ${strike} ${contract.type === "call" ? "Call" : "Put"} ${formatExpiration(contract.expiration, Date.now() / 1000)}`;
}

/** "AAPL" for a stock trade, "AAPL 350 Call Oct 30" for an option. */
export function tradeLabel(trade: Trade): string {
  return trade.contract
    ? contractLabel(trade.symbol, trade.contract)
    : trade.symbol;
}

/** "Buy" or "Sell", or for stocks "Short" (a sale that opened a short) and "Cover" (a buy that closed one). */
export function sideLabel(trade: Trade): string {
  if (!trade.contract) {
    if (trade.side === "sell" && trade.realizedPnl === undefined)
      return "Short";
    if (trade.side === "buy" && trade.realizedPnl !== undefined) return "Cover";
  }
  return trade.side === "buy" ? "Buy" : "Sell";
}

/** Dollars that changed hands in a trade. */
export function tradeTotal(trade: Trade): number {
  return trade.quantity * trade.price * (trade.contract ? CONTRACT_SIZE : 1);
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

export function optionUnrealizedPnl(
  position: OptionPosition,
  mark: number,
): number {
  return (mark - position.averageCost) * position.quantity * CONTRACT_SIZE;
}

/**
 * Cash plus every position at its latest price (or its cost, if no price is known yet).
 * `prices` holds stock prices by symbol and option marks by contract symbol.
 */
export function equity(
  account: Account,
  prices: Record<string, number>,
): number {
  const stocks = Object.values(account.positions).reduce(
    (total, position) =>
      total +
      position.quantity * (prices[position.symbol] ?? position.averageCost),
    0,
  );
  const options = Object.values(account.options).reduce(
    (total, position) =>
      total +
      position.quantity *
        CONTRACT_SIZE *
        (prices[position.contractSymbol] ?? position.averageCost),
    0,
  );
  return account.cash + stocks + options;
}

/** Profit or loss on everything still held, stocks and options. */
export function openPnl(
  account: Account,
  prices: Record<string, number>,
): number {
  const stocks = Object.values(account.positions).reduce(
    (total, position) =>
      total +
      unrealizedPnl(position, prices[position.symbol] ?? position.averageCost),
    0,
  );
  const options = Object.values(account.options).reduce(
    (total, position) =>
      total +
      optionUnrealizedPnl(
        position,
        prices[position.contractSymbol] ?? position.averageCost,
      ),
    0,
  );
  return stocks + options;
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
      // Accounts saved before options or limit orders existed lack those fields.
      return {
        ...saved,
        options: saved.options ?? {},
        orders: saved.orders ?? [],
      };
    }
  } catch {
    // A damaged save falls through to a fresh account rather than breaking the app.
  }
  return newAccount();
}

export function saveAccount(storage: KeyValueStorage, account: Account): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(account));
}
