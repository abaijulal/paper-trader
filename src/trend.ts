import { ema } from "./indicators";

export type TrendDirection = "up" | "down" | "sideways";

export interface TrendReading {
  direction: TrendDirection;
  price: number;
  /** The 20- and 50-candle averages. */
  fast: number;
  slow: number;
  /** Why, in a sentence. */
  reason: string;
}

const FAST = 20;
const SLOW = 50;
/** The fast average counts as rising or falling compared with this many candles ago. */
const SLOPE_CANDLES = 5;
/** Smaller moves of the fast average than this share of the price count as flat. */
const FLAT = 0.0005;

const money = (value: number) => `$${value.toFixed(2)}`;

/**
 * The trend on one candle size: up when the price is above its 20-candle
 * average, that average is above the 50-candle one, and the 20 is rising
 * (by at least 0.05% of the price over 5 candles, so wobbles count as flat);
 * down when all three point the other way; sideways otherwise. Null without
 * enough candles for the 50-candle average.
 */
export function readTrend(closes: number[]): TrendReading | null {
  if (closes.length < SLOW + SLOPE_CANDLES) return null;
  const fastLine = ema(closes, FAST);
  const slowLine = ema(closes, SLOW);
  const last = closes.length - 1;
  const price = closes[last];
  const fast = fastLine[last]!;
  const slow = slowLine[last]!;
  const before = fastLine[last - SLOPE_CANDLES]!;
  const slope = (fast - before) / price;
  const rising = slope > FLAT;
  const falling = slope < -FLAT;
  const averages = `20-candle average ${money(fast)}, 50-candle ${money(slow)}`;
  if (price > fast && fast > slow && rising) {
    return {
      direction: "up",
      price,
      fast,
      slow,
      reason: `Price ${money(price)} is above its rising 20-candle average, which is above the 50 (${averages}).`,
    };
  }
  if (price < fast && fast < slow && falling) {
    return {
      direction: "down",
      price,
      fast,
      slow,
      reason: `Price ${money(price)} is below its falling 20-candle average, which is below the 50 (${averages}).`,
    };
  }
  const why =
    price > fast === fast > slow
      ? `the 20-candle average is ${rising ? "rising" : falling ? "falling" : "flat"} against the trend`
      : "price and the averages point different ways";
  return {
    direction: "sideways",
    price,
    fast,
    slow,
    reason: `No clear trend: ${why} (${averages}).`,
  };
}

/** "All up", "All down", "All sideways", or "Mixed"; null until every reading is in. */
export function trendVerdict(
  readings: Array<TrendReading | null>,
): string | null {
  if (readings.length === 0 || readings.some((reading) => reading === null)) {
    return null;
  }
  const directions = new Set(readings.map((reading) => reading!.direction));
  if (directions.size > 1) return "Mixed";
  const [only] = directions;
  return `All ${only}`;
}
