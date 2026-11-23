/**
 * Price alerts: "tell me when TSLA reaches $400". Each goes off once, or, set
 * to repeat, every time the price crosses the level after crossing back.
 */

export interface PriceAlert {
  id: string;
  symbol: string;
  price: number;
  /** Whether the stock has to rise or fall to reach `price`, decided when it's set. */
  direction: "above" | "below";
  /** Milliseconds since 1970. */
  createdAt: number;
  /** When it (last) went off, and the price then; absent until it has. */
  firedAt?: number;
  firedPrice?: number;
  /** Goes off again each time the price crosses back and returns. */
  repeat?: boolean;
  /** How many times it has gone off. */
  fires?: number;
  /** A repeating alert that went off is re-armed once the price crosses back. */
  rearmed?: boolean;
}

/** Whether an alert can still go off: not yet fired, or set to repeat. */
export const isWaiting = (alert: PriceAlert) =>
  alert.firedAt === undefined || alert.repeat === true;

const ALERTS_KEY = "paper-alerts-v1";
export const MAX_ALERTS = 50;
/** Finished alerts kept for the list, newest first. */
const KEEP_FIRED = 10;
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

const money = (amount: number) => `$${amount.toFixed(2)}`;

export function describeAlert(alert: PriceAlert): string {
  return `${alert.symbol} ${alert.direction === "above" ? "rises to" : "falls to"} ${money(alert.price)}${alert.repeat ? ", every time" : ""}`;
}

/**
 * A new alert, or why it can't be set. `currentPrice` decides whether the
 * stock has to rise or fall to get there.
 */
export function makeAlert(
  rawSymbol: string,
  rawPrice: string,
  currentPrice: number | undefined,
  waiting: PriceAlert[],
  now: number,
  repeat = false,
): PriceAlert | string {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!TICKER.test(symbol)) return "Type a ticker symbol, like TSLA.";
  const price = Number(rawPrice.replace(/[$,\s]/g, ""));
  if (!rawPrice.trim() || !Number.isFinite(price) || price <= 0) {
    return "Type the price to watch for, like 400.";
  }
  if (currentPrice === undefined) {
    return `Couldn't get ${symbol}'s price. Check the ticker and try again.`;
  }
  const rounded = Math.round(price * 100) / 100;
  if (rounded === Math.round(currentPrice * 100) / 100) {
    return `${symbol} is at ${money(currentPrice)} right now. Pick a price above or below it.`;
  }
  if (waiting.length >= MAX_ALERTS) {
    return `You can have up to ${MAX_ALERTS} alerts waiting. Cancel one first.`;
  }
  return {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    symbol,
    price: rounded,
    direction: rounded > currentPrice ? "above" : "below",
    createdAt: now,
    ...(repeat ? { repeat: true } : {}),
  };
}

/**
 * Sets off every waiting alert whose price was reached, and re-arms repeating
 * ones once the price is back on the other side. Returns the new list (the
 * same object if nothing changed) and the alerts that just went off.
 */
export function checkAlerts(
  alerts: PriceAlert[],
  prices: Record<string, number>,
  now: number,
): { alerts: PriceAlert[]; fired: PriceAlert[] } {
  const fired: PriceAlert[] = [];
  let changed = false;
  const next = alerts.map((alert) => {
    const price = prices[alert.symbol];
    if (price === undefined || !isWaiting(alert)) return alert;
    const reached =
      alert.direction === "above" ? price >= alert.price : price <= alert.price;
    const ready = alert.firedAt === undefined || alert.rearmed === true;
    if (!ready) {
      // A repeating alert that went off waits for the price to cross back.
      if (reached) return alert;
      changed = true;
      return { ...alert, rearmed: true };
    }
    if (!reached) return alert;
    const done = {
      ...alert,
      firedAt: now,
      firedPrice: price,
      fires: (alert.fires ?? 0) + 1,
      ...(alert.repeat ? { rearmed: false } : {}),
    };
    fired.push(done);
    return done;
  });
  if (fired.length === 0 && !changed) return { alerts, fired };
  return { alerts: trimFired(next), fired };
}

/** Keeps every waiting alert and only the newest finished ones. */
function trimFired(alerts: PriceAlert[]): PriceAlert[] {
  const keep = new Set(
    alerts
      .filter((alert) => !isWaiting(alert))
      .sort((a, b) => (b.firedAt ?? 0) - (a.firedAt ?? 0))
      .slice(0, KEEP_FIRED)
      .map((alert) => alert.id),
  );
  return alerts.filter((alert) => isWaiting(alert) || keep.has(alert.id));
}

export function firedMessage(alert: PriceAlert): string {
  const times =
    alert.repeat && (alert.fires ?? 0) > 1 ? `, time ${alert.fires}` : "";
  return `🔔 ${alert.symbol} reached ${money(alert.price)} (now ${money(alert.firedPrice ?? alert.price)}${times})`;
}

export function loadAlerts(storage: Pick<Storage, "getItem">): PriceAlert[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(ALERTS_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (alert): alert is PriceAlert =>
        typeof alert === "object" &&
        alert !== null &&
        typeof alert.symbol === "string" &&
        typeof alert.price === "number" &&
        (alert.direction === "above" || alert.direction === "below"),
    );
  } catch {
    return [];
  }
}

// ---------- The list every page shares ----------

const listeners = new Set<() => void>();
let current: PriceAlert[] | null = null;

function shared(): PriceAlert[] {
  current ??= loadAlerts(localStorage);
  return current;
}

function update(next: PriceAlert[]) {
  current = next;
  try {
    localStorage.setItem(ALERTS_KEY, JSON.stringify(next));
  } catch {
    // Without storage, alerts last until the page closes.
  }
  listeners.forEach((listener) => listener());
}

export const alerts = {
  get all(): readonly PriceAlert[] {
    return shared();
  },
  get waiting(): PriceAlert[] {
    return shared().filter(isWaiting);
  },
  add(alert: PriceAlert): void {
    update([...shared(), alert]);
  },
  cancel(id: string): void {
    update(shared().filter((alert) => alert.id !== id));
  },
  clearFinished(): void {
    update(shared().filter(isWaiting));
  },
  /** Sets off alerts the prices reached; returns the ones that went off. */
  check(prices: Record<string, number>, now: number): PriceAlert[] {
    const result = checkAlerts(shared(), prices, now);
    if (result.alerts !== shared()) update(result.alerts);
    return result.fired;
  },
  onChange(listener: () => void): void {
    listeners.add(listener);
  },
};
