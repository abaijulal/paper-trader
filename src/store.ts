import { addSnapshot, cleanHistory, type Snapshot } from "./equityHistory";
import type { Quote } from "./marketApi";
import { type OrderEvent, processOrders } from "./orders";
import {
  type Account,
  equity,
  loadAccount,
  newAccount,
  saveAccount,
} from "./portfolio";

const HISTORY_KEY = "paper-equity-v1";

function loadHistory(): Snapshot[] {
  try {
    return cleanHistory(
      JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]"),
      Date.now(),
    );
  } catch {
    return [];
  }
}

/** State every page shares: the paper account, the latest prices, and account value over time. */
export const store = {
  account: loadAccount(localStorage),
  /** The latest price of every symbol seen. */
  prices: {} as Record<string, number>,
  /** The latest full quote of every symbol seen (name, day change, market hours). */
  quotes: {} as Record<string, Quote>,
  history: loadHistory(),
};

const listeners = new Set<() => void>();
const orderListeners = new Set<(event: OrderEvent) => void>();

/** Runs `listener` for each automatic fill (limit order, stop, or target). */
export function onOrderEvent(listener: (event: OrderEvent) => void): void {
  orderListeners.add(listener);
}

/** Fills any orders the new prices reached; returns whether the account changed. */
function fillReachedOrders(): boolean {
  const { account, events } = processOrders(
    store.account,
    store.prices,
    Date.now(),
  );
  if (account === store.account) return false;
  store.account = account;
  saveAccount(localStorage, account);
  events.forEach((event) =>
    orderListeners.forEach((listener) => listener(event)),
  );
  return true;
}

/** Runs `listener` whenever the account or a price changes. */
export function onStoreChange(listener: () => void): void {
  listeners.add(listener);
}

function changed(forceSnapshot: boolean) {
  const value = equity(store.account, store.prices);
  const history = addSnapshot(
    store.history,
    { time: Date.now(), value },
    forceSnapshot,
  );
  if (history !== store.history) {
    store.history = history;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }
  listeners.forEach((listener) => listener());
}

export function setAccount(account: Account): void {
  store.account = account;
  saveAccount(localStorage, account);
  changed(true);
}

export function resetAccount(): void {
  store.history = [];
  setAccount(newAccount());
}

export function setQuotes(quotes: Quote[]): void {
  for (const quote of quotes) {
    store.quotes[quote.symbol] = quote;
    store.prices[quote.symbol] = quote.price;
  }
  changed(fillReachedOrders());
}

/** Stores the latest mark (fair price) of option contracts, by contract symbol. */
export function setMarks(marks: Record<string, number>): void {
  Object.assign(store.prices, marks);
  changed(false);
}
