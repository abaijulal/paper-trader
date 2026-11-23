/**
 * Indicator alerts: "tell me when AAPL's RSI rises above 70" or "when TSLA
 * crosses above its 50-day average". Like price alerts, each is set while the
 * condition is false and goes off the first time it becomes true; a repeating
 * one re-arms when the condition turns false and goes off again.
 */
import { ema, rsi, sma } from "./indicators";

/** The candles an alert reads: 5-minute bars for day trading, daily bars for swings. */
export type AlertCandles = "5m" | "1D";

export const MOVING_AVERAGES = {
  ema9: { name: "9 EMA", values: (closes: number[]) => ema(closes, 9) },
  ema21: { name: "21 EMA", values: (closes: number[]) => ema(closes, 21) },
  sma20: { name: "20 SMA", values: (closes: number[]) => sma(closes, 20) },
  sma50: { name: "50 SMA", values: (closes: number[]) => sma(closes, 50) },
  sma200: { name: "200 SMA", values: (closes: number[]) => sma(closes, 200) },
} as const;

export type MovingAverage = keyof typeof MOVING_AVERAGES;

export type IndicatorCondition =
  | { kind: "rsi"; direction: "above" | "below"; level: number }
  | { kind: "average"; direction: "above" | "below"; line: MovingAverage };

export interface IndicatorAlert {
  id: string;
  symbol: string;
  candles: AlertCandles;
  condition: IndicatorCondition;
  /** Milliseconds since 1970. */
  createdAt: number;
  /** When it (last) went off, and what it read then; absent until it has. */
  firedAt?: number;
  firedText?: string;
  /** Goes off again each time the condition turns false and then true. */
  repeat?: boolean;
  /** How many times it has gone off. */
  fires?: number;
  /** A repeating alert that went off is re-armed once the condition is false again. */
  rearmed?: boolean;
}

/** Whether an indicator alert can still go off: not yet fired, or set to repeat. */
export const isIndicatorWaiting = (alert: IndicatorAlert) =>
  alert.firedAt === undefined || alert.repeat === true;

export const MAX_INDICATOR_ALERTS = 20;
const KEEP_FIRED = 10;
const TICKER = /^\^?[A-Z0-9][A-Z0-9.=-]{0,11}$/;

const CANDLE_NAMES: Record<AlertCandles, string> = {
  "5m": "5-minute",
  "1D": "daily",
};

/** What an indicator reads on the newest candle, or null without enough history. */
export interface Reading {
  close: number;
  /** RSI, or the moving average's price. */
  value: number;
}

export function readIndicator(
  closes: number[],
  condition: IndicatorCondition,
): Reading | null {
  if (closes.length === 0) return null;
  const series =
    condition.kind === "rsi"
      ? rsi(closes)
      : MOVING_AVERAGES[condition.line].values(closes);
  const value = series[series.length - 1];
  return value === null || value === undefined
    ? null
    : { close: closes[closes.length - 1], value };
}

/** Whether the condition holds on the newest candle. */
export function conditionMet(
  condition: IndicatorCondition,
  reading: Reading,
): boolean {
  if (condition.kind === "rsi") {
    return condition.direction === "above"
      ? reading.value >= condition.level
      : reading.value <= condition.level;
  }
  return condition.direction === "above"
    ? reading.close > reading.value
    : reading.close < reading.value;
}

/** "AAPL's 5-minute RSI rises above 70" or "TSLA crosses above its daily 50 SMA". */
export function describeIndicatorAlert(alert: IndicatorAlert): string {
  const { condition, symbol } = alert;
  const candles = CANDLE_NAMES[alert.candles];
  const every = alert.repeat ? ", every time" : "";
  if (condition.kind === "rsi") {
    return `${symbol}'s ${candles} RSI ${condition.direction === "above" ? "rises above" : "falls below"} ${condition.level}${every}`;
  }
  return `${symbol} crosses ${condition.direction} its ${candles} ${MOVING_AVERAGES[condition.line].name}${every}`;
}

/** What the indicator reads now, in words, e.g. "RSI 64.2" or "50 SMA $231.40". */
export function readingText(
  condition: IndicatorCondition,
  reading: Reading,
): string {
  return condition.kind === "rsi"
    ? `RSI ${reading.value.toFixed(1)}`
    : `${MOVING_AVERAGES[condition.line].name} $${reading.value.toFixed(2)}`;
}

/**
 * A new alert, or why it can't be set. `reading` is the indicator now: an
 * alert for something that's already true would go off at once, so it's refused.
 */
export function makeIndicatorAlert(
  rawSymbol: string,
  candles: AlertCandles,
  condition: IndicatorCondition,
  reading: Reading | null,
  waiting: IndicatorAlert[],
  now: number,
  repeat = false,
): IndicatorAlert | string {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!TICKER.test(symbol)) return "Type a ticker symbol, like TSLA.";
  if (
    condition.kind === "rsi" &&
    !(
      Number.isFinite(condition.level) &&
      condition.level > 0 &&
      condition.level < 100
    )
  ) {
    return "Pick an RSI level between 1 and 99, like 70 or 30.";
  }
  if (reading === null) {
    return `Not enough ${CANDLE_NAMES[candles]} history for ${symbol} yet. Try daily candles or a shorter average.`;
  }
  const alert: IndicatorAlert = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    symbol,
    candles,
    condition,
    createdAt: now,
    ...(repeat ? { repeat: true } : {}),
  };
  if (conditionMet(condition, reading)) {
    const other = condition.direction === "above" ? "below" : "above";
    return condition.kind === "rsi"
      ? `${symbol}'s ${CANDLE_NAMES[candles]} RSI is ${reading.value.toFixed(1)} already. Pick a level it hasn't reached, or "${other === "above" ? "rises above" : "falls below"}".`
      : `${symbol} is already ${condition.direction} its ${MOVING_AVERAGES[condition.line].name} ($${reading.value.toFixed(2)}). Pick "crosses ${other}" instead.`;
  }
  if (waiting.length >= MAX_INDICATOR_ALERTS) {
    return `You can have up to ${MAX_INDICATOR_ALERTS} indicator alerts waiting. Cancel one first.`;
  }
  return alert;
}

/** The candle series an alert needs, as "SYMBOL candles", so each is fetched once. */
export const seriesKey = (alert: Pick<IndicatorAlert, "symbol" | "candles">) =>
  `${alert.symbol} ${alert.candles}`;

/**
 * Sets off waiting alerts whose condition now holds, given closing prices per
 * series. Returns the new list (the same object if nothing fired) and the ones that went off.
 */
export function checkIndicatorAlerts(
  alerts: IndicatorAlert[],
  closesBySeries: Record<string, number[]>,
  now: number,
): { alerts: IndicatorAlert[]; fired: IndicatorAlert[] } {
  const fired: IndicatorAlert[] = [];
  let changed = false;
  const next = alerts.map((alert) => {
    const closes = closesBySeries[seriesKey(alert)];
    if (!closes || !isIndicatorWaiting(alert)) return alert;
    const reading = readIndicator(closes, alert.condition);
    if (!reading) return alert;
    const met = conditionMet(alert.condition, reading);
    const ready = alert.firedAt === undefined || alert.rearmed === true;
    if (!ready) {
      // A repeating alert that went off waits for the condition to turn false.
      if (met) return alert;
      changed = true;
      return { ...alert, rearmed: true };
    }
    if (!met) return alert;
    const done = {
      ...alert,
      firedAt: now,
      firedText: `${readingText(alert.condition, reading)}, price $${reading.close.toFixed(2)}`,
      fires: (alert.fires ?? 0) + 1,
      ...(alert.repeat ? { rearmed: false } : {}),
    };
    fired.push(done);
    return done;
  });
  if (fired.length === 0 && !changed) return { alerts, fired };
  const keep = new Set(
    next
      .filter((alert) => !isIndicatorWaiting(alert))
      .sort((a, b) => (b.firedAt ?? 0) - (a.firedAt ?? 0))
      .slice(0, KEEP_FIRED)
      .map((alert) => alert.id),
  );
  return {
    alerts: next.filter(
      (alert) => isIndicatorWaiting(alert) || keep.has(alert.id),
    ),
    fired,
  };
}

/** The notice when it goes off, e.g. "📈 AAPL's 5-minute RSI rose above 70 (RSI 71.2, price $231.40)". */
export function indicatorFiredMessage(alert: IndicatorAlert): string {
  const { condition, symbol } = alert;
  const candles = CANDLE_NAMES[alert.candles];
  const what =
    condition.kind === "rsi"
      ? `${symbol}'s ${candles} RSI ${condition.direction === "above" ? "rose above" : "fell below"} ${condition.level}`
      : `${symbol} crossed ${condition.direction} its ${candles} ${MOVING_AVERAGES[condition.line].name}`;
  const times =
    alert.repeat && (alert.fires ?? 0) > 1 ? `, time ${alert.fires}` : "";
  return `📈 ${what} (${alert.firedText ?? "now"}${times})`;
}

const STORAGE_KEY = "paper-indicator-alerts-v1";

export function loadIndicatorAlerts(
  storage: Pick<Storage, "getItem">,
): IndicatorAlert[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (alert): alert is IndicatorAlert =>
        typeof alert === "object" &&
        alert !== null &&
        typeof alert.symbol === "string" &&
        (alert.candles === "5m" || alert.candles === "1D") &&
        typeof alert.condition === "object" &&
        alert.condition !== null &&
        (alert.condition.kind === "rsi" ||
          (alert.condition.kind === "average" &&
            alert.condition.line in MOVING_AVERAGES)),
    );
  } catch {
    return [];
  }
}

// ---------- The list every page shares ----------

const listeners = new Set<() => void>();
let current: IndicatorAlert[] | null = null;

function shared(): IndicatorAlert[] {
  current ??= loadIndicatorAlerts(localStorage);
  return current;
}

function update(next: IndicatorAlert[]) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Without storage, alerts last until the page closes.
  }
  listeners.forEach((listener) => listener());
}

export const indicatorAlerts = {
  get all(): readonly IndicatorAlert[] {
    return shared();
  },
  get waiting(): IndicatorAlert[] {
    return shared().filter(isIndicatorWaiting);
  },
  add(alert: IndicatorAlert): void {
    update([...shared(), alert]);
  },
  cancel(id: string): void {
    update(shared().filter((alert) => alert.id !== id));
  },
  clearFinished(): void {
    update(shared().filter(isIndicatorWaiting));
  },
  /** Sets off alerts whose condition now holds; returns the ones that went off. */
  check(
    closesBySeries: Record<string, number[]>,
    now: number,
  ): IndicatorAlert[] {
    const result = checkIndicatorAlerts(shared(), closesBySeries, now);
    if (result.alerts !== shared()) update(result.alerts);
    return result.fired;
  },
  onChange(listener: () => void): void {
    listeners.add(listener);
  },
};
