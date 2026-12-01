import type { OptionType } from "../server/blackScholes";
import { formatExpiration, hasExpired } from "../server/optionDates";
import type { StrategyGroup } from "./strategyGroups";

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
  /** Contracts held: positive when bought, negative when sold to open (written). */
  quantity: number;
  /** Premium per share (the quoted option price): paid for a long, received for a short. */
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
  /** What the trader wrote about it afterwards: the lesson, in their words. */
  journal?: string;
  /** Mistakes the trader ticked when reviewing it (ids from mistakes.ts). */
  mistakes?: string[];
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
  /** Option strategies placed from the Strategy builder, oldest first (see strategyGroups.ts). */
  strategies: StrategyGroup[];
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
    strategies: [],
  };
}

const roundCents = (amount: number) => Math.round(amount * 100) / 100;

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

/** How a short option is backed, and the cash set aside for it. */
export interface OptionBacking {
  kind: "shares" | "spread" | "cash";
  collateral: number;
}

/**
 * The backing for every option sold to open, contract by contract, the way a
 * broker would count it. A short call is covered by 100 held shares per contract
 * (no cash needed). Otherwise a short option pairs with a bought option of the
 * same type and expiration: nothing is set aside when the bought strike is the
 * better one (lower for calls, higher for puts), else the gap between the strikes
 * × 100, the most the pair can lose. Anything left is cash-secured: the
 * strike × 100, for a naked call too, so every sale has backing.
 */
export function optionBackings(account: Account): OptionBacking[] {
  const backings: OptionBacking[] = [];
  const positions = Object.values(account.options);
  const sharesLeft: Record<string, number> = {};
  for (const position of Object.values(account.positions)) {
    sharesLeft[position.symbol] = Math.max(0, position.quantity);
  }
  const groups = new Map<string, OptionPosition[]>();
  for (const position of positions) {
    const key = `${position.underlying} ${position.expiration} ${position.type}`;
    groups.set(key, [...(groups.get(key) ?? []), position]);
  }
  for (const group of groups.values()) {
    const isCall = group[0].type === "call";
    const underlying = group[0].underlying;
    // One entry per contract, so pairing is a matter of counting.
    const shorts = group
      .filter((position) => position.quantity < 0)
      .flatMap((position) => Array(-position.quantity).fill(position.strike));
    const longs = group
      .filter((position) => position.quantity > 0)
      .flatMap((position) => Array(position.quantity).fill(position.strike));
    // Pairing in strike order (calls from the lowest, puts from the highest)
    // gives each short the bought option that protects it best.
    const inOrder = (a: number, b: number) => (isCall ? a - b : b - a);
    shorts.sort(inOrder);
    longs.sort(inOrder);
    for (const strike of shorts) {
      if (isCall && (sharesLeft[underlying] ?? 0) >= CONTRACT_SIZE) {
        sharesLeft[underlying] -= CONTRACT_SIZE;
        backings.push({ kind: "shares", collateral: 0 });
        continue;
      }
      const long = longs.shift();
      if (long !== undefined) {
        const gap = isCall ? long - strike : strike - long;
        backings.push({
          kind: "spread",
          collateral: Math.max(0, gap) * CONTRACT_SIZE,
        });
        continue;
      }
      backings.push({ kind: "cash", collateral: strike * CONTRACT_SIZE });
    }
  }
  return backings;
}

/** Cash set aside for options sold to open (see `optionBackings`). */
export function optionCollateral(account: Account): number {
  return roundCents(
    optionBackings(account).reduce((sum, item) => sum + item.collateral, 0),
  );
}

/**
 * Cash free to open new positions. Shorting adds the sale's proceeds to cash, but both
 * those proceeds and an equal amount of collateral are set aside until the short is covered.
 * Options sold to open set aside their collateral too.
 */
export function buyingPower(account: Account): number {
  return roundCents(
    account.cash - 2 * shortCollateral(account) - optionCollateral(account),
  );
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

/**
 * Closes all of a stock position, or half of it (rounded down, at least 1
 * share), at `price`: sells a long, buys back a short.
 */
export function closePosition(
  account: Account,
  symbol: string,
  portion: "all" | "half",
  price: number,
  time: number,
): Account {
  const held = account.positions[symbol];
  if (!held) throw new Error(`You have no ${symbol} position.`);
  const size = Math.abs(held.quantity);
  const quantity = portion === "all" ? size : Math.max(1, Math.floor(size / 2));
  return placeMarketOrder(
    account,
    { symbol, side: held.quantity > 0 ? "sell" : "buy", quantity },
    price,
    time,
  );
}

export interface OptionOrder {
  underlying: string;
  contract: OptionContract;
  side: Side;
  /** Contracts. */
  quantity: number;
}

/**
 * Fills an option order at `premium` per share (× 100 per contract), returning the
 * updated account. Buying opens a long or closes a short; selling closes a long or,
 * with nothing held, sells to open a short that sets aside collateral (see `optionBackings`).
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
  const label = contractLabel(underlying, contract);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Enter a whole number of contracts, 1 or more.");
  }
  if (!(premium > 0) && !(settlement !== undefined && premium === 0)) {
    throw new Error("No live price yet. Wait a moment and try again.");
  }
  const key = contract.contractSymbol;
  const held = account.options[key];
  const current = held?.quantity ?? 0;
  const after = current + (side === "buy" ? quantity : -quantity);
  if (current > 0 && after < 0) {
    throw new Error(
      `You hold ${current} ${label}. Sell ${current === 1 ? "it" : "those"} to close first, then sell to open.`,
    );
  }
  if (current < 0 && after > 0) {
    throw new Error(
      `You're short ${-current} ${label}. Buy ${-current} to close first, then buy more.`,
    );
  }
  const total = roundCents(quantity * premium * CONTRACT_SIZE);
  const opening = current === 0 || (side === "buy") === current > 0;
  let averageCost = held?.averageCost ?? premium;
  let realized: number | undefined;
  if (opening) {
    averageCost =
      (Math.abs(current) * averageCost + quantity * premium) /
      (Math.abs(current) + quantity);
  } else {
    // Closing: a long profits when the premium rose, a short when it fell.
    realized = roundCents(
      (premium - averageCost) *
        quantity *
        CONTRACT_SIZE *
        (current > 0 ? 1 : -1),
    );
  }
  const cash = roundCents(account.cash + (side === "buy" ? -total : total));
  const options = { ...account.options };
  if (after !== 0) {
    options[key] = { ...contract, underlying, quantity: after, averageCost };
  } else {
    delete options[key];
  }
  const next = { ...account, cash, options };

  if (opening) {
    const available = buyingPower(account);
    if (side === "buy" && total > available) {
      throw new Error(
        `Not enough cash: that costs ${total.toFixed(2)} and you have ${available.toFixed(2)} available.`,
      );
    }
    if (side === "sell") {
      const needed = roundCents(
        optionCollateral(next) - optionCollateral(account),
      );
      if (needed > available) {
        throw new Error(
          `Not enough cash to sell to open: this sets aside ${needed.toFixed(2)} as collateral until you buy it back, and you have ${available.toFixed(2)} available.`,
        );
      }
    }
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
  if (realized !== undefined) trade.realizedPnl = realized;
  if (settlement) trade.note = settlement;
  return { ...next, trades: [trade, ...account.trades] };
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
 * Closes every expired option at its intrinsic value (worthless if out of the money);
 * an option sold to open is bought back at that value, so a short pays what it owes.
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
    // A long is sold for what it's worth; a short is bought back for what it owes.
    settled = placeOptionOrder(
      settled,
      {
        underlying: position.underlying,
        contract: position,
        side: position.quantity > 0 ? "sell" : "buy",
        quantity: Math.abs(position.quantity),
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

/**
 * "Buy" or "Sell"; for stocks "Short" (a sale that opened a short) and "Cover" (a buy
 * that closed one); for options "Sell to open" and "Buy to close".
 */
export function sideLabel(trade: Trade): string {
  const openedShort = trade.side === "sell" && trade.realizedPnl === undefined;
  const closedShort = trade.side === "buy" && trade.realizedPnl !== undefined;
  if (trade.contract) {
    if (openedShort) return "Sell to open";
    if (closedShort) return "Buy to close";
  } else {
    if (openedShort) return "Short";
    if (closedShort) return "Cover";
  }
  return trade.side === "buy" ? "Buy" : "Sell";
}

/** Dollars that changed hands in a trade. */
export function tradeTotal(trade: Trade): number {
  return trade.quantity * trade.price * (trade.contract ? CONTRACT_SIZE : 1);
}

/** The longest note a trade can carry. */
export const JOURNAL_MAX = 280;

/**
 * Saves the trader's review of a trade: the note (trimmed and capped) and, when
 * given, the mistakes ticked. An empty note or an empty list removes it.
 */
export function setTradeJournal(
  account: Account,
  tradeId: string,
  text: string,
  mistakes?: string[],
): Account {
  const journal = text.trim().slice(0, JOURNAL_MAX);
  return {
    ...account,
    trades: account.trades.map((trade) => {
      if (trade.id !== tradeId) return trade;
      const { journal: _note, mistakes: previous, ...rest } = trade;
      const ticked = mistakes ?? previous ?? [];
      return {
        ...rest,
        ...(journal ? { journal } : {}),
        ...(ticked.length > 0 ? { mistakes: [...new Set(ticked)] } : {}),
      };
    }),
  };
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

/** Loads the account saved under `key` (each paper account has its own; see accounts.ts). */
export function loadAccount(
  storage: KeyValueStorage,
  key = STORAGE_KEY,
): Account {
  try {
    const saved = JSON.parse(storage.getItem(key) ?? "null") as Account | null;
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
        strategies: saved.strategies ?? [],
      };
    }
  } catch {
    // A damaged save falls through to a fresh account rather than breaking the app.
  }
  return newAccount();
}

export function saveAccount(
  storage: KeyValueStorage,
  account: Account,
  key = STORAGE_KEY,
): void {
  storage.setItem(key, JSON.stringify(account));
}
