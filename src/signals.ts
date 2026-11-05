import { lastValue, macd, recentCross, rsi, sma } from "./indicators";
import type { Candle } from "./marketApi";

export type Lean = "bullish" | "bearish" | "watch";

/** A practice trade idea from one chart signal, explained in plain words. */
export interface Idea {
  symbol: string;
  title: string;
  lean: Lean;
  /** What the signal means. */
  detail: string;
  /** Why it might not work. */
  risk: string;
  /** For sorting: stronger and more recent signals first. */
  strength: number;
}

/** Where a stock stands on each indicator today. */
export interface Snapshot {
  symbol: string;
  price: number;
  /** Today's move as a fraction, e.g. 0.012 for +1.2%. */
  change: number | null;
  rsi: number | null;
  /** How far price is above (+) or below (−) its 50-day average, as a fraction. */
  versus50: number | null;
  versus200: number | null;
  macdRising: boolean | null;
  /** How far price is below its 52-week high, as a fraction (0 at the high). */
  fromHigh: number;
  /** How far price is above its 52-week low, as a fraction (0 at the low). */
  fromLow: number;
  /** Today's volume compared with the 20-day average. */
  volumeRatio: number | null;
}

const DAYS = ["today", "yesterday", "2 days ago", "3 days ago"];
const when = (barsAgo: number) => DAYS[barsAgo] ?? `${barsAgo} days ago`;
const percent = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;

/** Reads every signal from a stock's daily candles (oldest first, about a year). */
export function scanSymbol(
  symbol: string,
  candles: Candle[],
): { snapshot: Snapshot; ideas: Idea[] } {
  const closes = candles.map((candle) => candle.close);
  const volumes = candles.map((candle) => candle.volume);
  const price = closes[closes.length - 1];
  const previous = closes[closes.length - 2];
  const average50 = sma(closes, 50);
  const average200 = sma(closes, 200);
  const strength14 = lastValue(rsi(closes));
  const { macd: macdLine, signal } = macd(closes);
  const yearHigh = Math.max(...candles.map((candle) => candle.high));
  const yearLow = Math.min(...candles.map((candle) => candle.low));
  const priorVolumes = volumes.slice(-21, -1);
  const averageVolume =
    priorVolumes.reduce((sum, volume) => sum + volume, 0) /
    (priorVolumes.length || 1);
  const ma50 = lastValue(average50);
  const ma200 = lastValue(average200);
  const macdNow = lastValue(macdLine);
  const signalNow = lastValue(signal);

  const snapshot: Snapshot = {
    symbol,
    price,
    change: previous ? price / previous - 1 : null,
    rsi: strength14,
    versus50: ma50 ? price / ma50 - 1 : null,
    versus200: ma200 ? price / ma200 - 1 : null,
    macdRising:
      macdNow === null || signalNow === null ? null : macdNow > signalNow,
    fromHigh: price / yearHigh - 1,
    fromLow: price / yearLow - 1,
    volumeRatio:
      averageVolume > 0 ? volumes[volumes.length - 1] / averageVolume : null,
  };

  const ideas: Idea[] = [];
  const add = (idea: Omit<Idea, "symbol">) => ideas.push({ symbol, ...idea });

  if (strength14 !== null && strength14 < 30) {
    add({
      title: `${symbol} looks oversold (RSI ${strength14.toFixed(0)})`,
      lean: "bullish",
      detail:
        "RSI measures how fast price has moved over the last 14 days. Under 30 means it fell hard and fast, and stocks often bounce from there as sellers run out.",
      risk: "In a real downtrend, oversold can stay oversold. Many traders wait for a green day first, or set a stop under the recent low.",
      strength: 30 - strength14 + 10,
    });
  } else if (strength14 !== null && strength14 > 70) {
    add({
      title: `${symbol} looks overbought (RSI ${strength14.toFixed(0)})`,
      lean: "watch",
      detail:
        "Over 70 means it rose hard and fast. Stocks often pause or pull back from here, so it can be a poor moment to start a new position.",
      risk: "Strong stocks can stay overbought for weeks. It isn't a reason to bet against it by itself.",
      strength: strength14 - 70 + 5,
    });
  }

  const longTrend = recentCross(average50, average200, 10);
  if (longTrend) {
    const golden = longTrend.direction === "above";
    add({
      title: `${symbol} ${golden ? "golden" : "death"} cross ${when(longTrend.barsAgo)}`,
      lean: golden ? "bullish" : "bearish",
      detail: golden
        ? "The 50-day average crossed above the 200-day: the medium-term trend just turned up. Longer-term traders watch this closely."
        : "The 50-day average crossed below the 200-day: the medium-term trend just turned down.",
      risk: "Moving averages lag, so much of the move may have already happened by the time they cross.",
      strength: 25 - longTrend.barsAgo,
    });
  }

  const priceSeries = closes.map((close) => close as number | null);
  const break50 = recentCross(priceSeries, average50, 3);
  if (break50) {
    const up = break50.direction === "above";
    add({
      title: `${symbol} ${up ? "broke above" : "fell below"} its 50-day average ${when(break50.barsAgo)}`,
      lean: up ? "bullish" : "bearish",
      detail: up
        ? "Closing above the 50-day average often means buyers are back in control of the medium-term trend."
        : "Closing below the 50-day average often means sellers are taking over the medium-term trend.",
      risk: "Price often wiggles back and forth across an average. A second close on the same side makes it more convincing.",
      strength: 15 - break50.barsAgo * 2,
    });
  }

  const macdCross = recentCross(macdLine, signal, 3);
  if (macdCross) {
    const up = macdCross.direction === "above";
    add({
      title: `${symbol} MACD crossed ${up ? "up" : "down"} ${when(macdCross.barsAgo)}`,
      lean: up ? "bullish" : "bearish",
      detail: up
        ? "MACD compares a fast and a slow moving average. Crossing above its signal line means upward momentum is building."
        : "MACD crossing below its signal line means momentum is fading or turning down.",
      risk: "MACD gives many false signals when a stock moves sideways. It works best in a clear trend.",
      strength: 12 - macdCross.barsAgo * 2,
    });
  }

  if (price >= yearHigh * 0.99) {
    add({
      title: `${symbol} is at a 52-week high`,
      lean: "bullish",
      detail:
        "At a new high, nobody who bought in the past year is sitting at a loss waiting to sell. Momentum traders buy breakouts like this.",
      risk: "Breakouts often fail. A close back below the old high is a warning sign.",
      strength: 14,
    });
  } else if (price <= yearLow * 1.03) {
    add({
      title: `${symbol} is near its 52-week low`,
      lean: "bearish",
      detail:
        "Price is near the lowest point of the past year. That can be a bargain or a stock in real trouble.",
      risk: "Buying near lows is catching a falling knife if the low breaks. Wait to see if it holds.",
      strength: 13,
    });
  }

  if (snapshot.volumeRatio !== null && snapshot.volumeRatio >= 2) {
    add({
      title: `${symbol} has unusual volume (${snapshot.volumeRatio.toFixed(1)}× normal)`,
      lean: "watch",
      detail:
        "Heavy volume means big traders are active, often because of news. The direction of today's candle hints at which side is winning.",
      risk: "Volume shows interest, not direction. Check the news before acting on it.",
      strength: 8 + snapshot.volumeRatio,
    });
  }

  if (snapshot.change !== null && Math.abs(snapshot.change) >= 0.03) {
    const up = snapshot.change > 0;
    add({
      title: `${symbol} ${up ? "jumped" : "dropped"} ${percent(Math.abs(snapshot.change))} today`,
      lean: "watch",
      detail: up
        ? "Big up days can start a new trend, or fade as early buyers take profits."
        : "Big down days can be an overreaction that bounces, or the start of more selling.",
      risk: "Day traders often wait for the first pullback rather than chasing a big move.",
      strength: Math.abs(snapshot.change) * 200,
    });
  }

  return { snapshot, ideas };
}
