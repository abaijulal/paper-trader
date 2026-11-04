import { AHEAD } from "./guessGame";
import { lastValue, sma } from "./indicators";
import type { Candle } from "./marketApi";
import { findPatterns } from "./patterns";
import { scanSymbol } from "./signals";

/** One thing on the chart that hinted at the next move. */
export interface Clue {
  text: string;
  lean: "up" | "down" | "neutral";
  /** Whether it pointed the way price actually went; null for neutral clues. */
  agreed: boolean | null;
}

const SIGNAL_LEAN = {
  bullish: "up",
  bearish: "down",
  watch: "neutral",
} as const;
const PATTERN_LEAN = {
  bullish: "up",
  bearish: "down",
  neutral: "neutral",
} as const;
const CANDLES_AGO = [
  "on the last candle",
  "on the candle before the last",
  "2 candles before the last one",
];

/** The day of a daily candle (its time is midnight in the exchange's time). */
export const candleDate = (candle: Candle) =>
  new Date(candle.time * 1000).toISOString().slice(0, 10);

/**
 * What the chart showed at the guess: trend, candle patterns on the last few
 * candles, and the Ideas page's signals, each marked by whether it was right.
 */
export function chartClues(
  symbol: string,
  candles: Candle[],
  day: number,
  change: number,
): Clue[] {
  const agreed = (lean: Clue["lean"]) =>
    lean === "neutral" ? null : lean === "up" ? change > 0 : change < 0;
  const clue = (text: string, lean: Clue["lean"]): Clue => ({
    text,
    lean,
    agreed: agreed(lean),
  });
  const upToDay = candles.slice(0, day + 1);
  const closes = upToDay.map((candle) => candle.close);
  const price = closes[closes.length - 1];
  const average20 = lastValue(sma(closes, 20));
  const average50 = lastValue(sma(closes, 50));
  const clues: Clue[] = [];

  if (average20 !== null && average50 !== null) {
    if (price > average20 && price > average50) {
      clues.push(
        clue("Uptrend: price was above its 20- and 50-day averages.", "up"),
      );
    } else if (price < average20 && price < average50) {
      clues.push(
        clue("Downtrend: price was below its 20- and 50-day averages.", "down"),
      );
    } else {
      clues.push(
        clue(
          "Mixed trend: price was between its 20- and 50-day averages.",
          "neutral",
        ),
      );
    }
  }

  const recent = upToDay.slice(-25);
  for (const pattern of findPatterns(recent)) {
    const ago = recent.length - 1 - pattern.index;
    if (ago < CANDLES_AGO.length) {
      clues.push(
        clue(
          `A ${pattern.name.toLowerCase()} formed ${CANDLES_AGO[ago]}.`,
          PATTERN_LEAN[pattern.bias],
        ),
      );
    }
  }

  // The Ideas page's signals need about a year of candles.
  const { ideas } = scanSymbol(symbol, upToDay.slice(-252));
  for (const idea of ideas
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 3)) {
    const text = idea.title
      .replace(`${symbol} `, "")
      .replace(/ today\b/, " on the last candle")
      .replace(/ yesterday\b/, " on the candle before");
    clues.push(
      clue(
        `${text.charAt(0).toUpperCase()}${text.slice(1)}.`,
        SIGNAL_LEAN[idea.lean],
      ),
    );
  }
  return clues;
}

/** One line on how the clues lined up with what happened. */
export function clueSummary(clues: Clue[], change: number): string {
  const up = clues.filter((item) => item.lean === "up").length;
  const down = clues.filter((item) => item.lean === "down").length;
  const moved =
    change > 0 ? "it went up" : change < 0 ? "it went down" : "it stayed flat";
  if (up === 0 && down === 0) {
    return `The chart gave no clear clues, and ${moved}. A ${AHEAD}-day move with no clues is close to a coin flip.`;
  }
  const leaning = up > down ? "up" : down > up ? "down" : null;
  const count = `${up} clue${up === 1 ? "" : "s"} pointed up and ${down} down`;
  if (leaning === null) return `${count}, so it was a toss-up, and ${moved}.`;
  const right = (leaning === "up") === change > 0 && change !== 0;
  return `${count}, so the chart leaned ${leaning}, and ${moved}. ${right ? "The clues were right this time." : "The clues were wrong this time, which happens a lot over just a few days."}`;
}

/** How the whole market did over the same days, and how nervous traders were. */
export function marketBackground(
  date: string,
  isMarketItself: boolean,
  spy: Candle[] | null,
  vix: Candle[] | null,
): string[] {
  const lines: string[] = [];
  const percent = (fraction: number) =>
    `${fraction >= 0 ? "+" : "−"}${Math.abs(fraction * 100).toFixed(1)}%`;
  if (spy && !isMarketItself) {
    const index = spy.findIndex((candle) => candleDate(candle) === date);
    if (index >= 0 && index + AHEAD < spy.length) {
      const move = spy[index + AHEAD].close / spy[index].close - 1;
      lines.push(
        `The whole market (SPY) moved ${percent(move)} over the same ${AHEAD} days${
          Math.abs(move) >= 0.02
            ? move > 0
              ? ", a strong week that lifted most stocks."
              : ", a weak week that dragged most stocks down."
            : "."
        }`,
      );
    }
  }
  if (vix) {
    const level = vix.find((candle) => candleDate(candle) === date)?.close;
    if (level !== undefined) {
      const mood =
        level >= 35
          ? "very fearful"
          : level >= 25
            ? "fearful"
            : level >= 15
              ? "normal"
              : "calm";
      lines.push(
        `The VIX fear gauge was ${level.toFixed(0)} that day, so traders were ${mood}.${
          level >= 25
            ? " Big swings either way are more likely when fear is high."
            : ""
        }`,
      );
    }
  }
  return lines;
}
