import type { IndicatorId } from "./chartIndicators";
import { formatMoney } from "./format";

/** A short beginner explanation shown when someone clicks an ⓘ button. */
export interface Guide {
  title: string;
  points: Array<{ heading: string; text: string }>;
}

function indicatorGuide(
  title: string,
  what: string,
  read: string,
  use: string,
  watch: string,
): Guide {
  return {
    title,
    points: [
      { heading: "What it is", text: what },
      { heading: "How to read it", text: read },
      { heading: "How traders use it", text: use },
      { heading: "Watch out", text: watch },
    ],
  };
}

export const INDICATOR_GUIDES: Record<IndicatorId, Guide> = {
  sma20: indicatorGuide(
    "SMA 20 (simple moving average)",
    "A line through the average closing price of the last 20 candles. It smooths out the wiggles so you can see the short-term trend.",
    "Price above the line and the line pointing up: the short-term trend is up. Price below a falling line: it is down.",
    "Some traders buy when price pulls back to a rising SMA 20 and bounces off it, and sell when price closes clearly below it.",
    "When price moves sideways it crosses the line back and forth, and each cross means little.",
  ),
  sma50: indicatorGuide(
    "SMA 50 (simple moving average)",
    "The average closing price of the last 50 candles: a slower line that shows the medium-term trend.",
    "If the SMA 20 is above the SMA 50, the recent trend is stronger than the medium one. Price often pauses near this line.",
    "Traders watch for price to bounce off the SMA 50 in an uptrend, or for the SMA 20 to cross above or below it.",
    "It reacts slowly, so by the time it turns, much of the move may already be over.",
  ),
  sma200: indicatorGuide(
    "SMA 200 (simple moving average)",
    "The average closing price of the last 200 candles. On the 1D chart it is the best-known long-term trend line.",
    "Price above the SMA 200: many people consider the stock in a long-term uptrend. Below it: a downtrend.",
    "The SMA 50 crossing above the SMA 200 is called a golden cross (bullish); crossing below is a death cross (bearish).",
    "On short candles (1m, 5m) 200 candles is only a few hours, so it means much less than on the daily chart.",
  ),
  ema9: indicatorGuide(
    "EMA 9 (exponential moving average)",
    "An average of the last 9 candles that counts the newest candles more, so it hugs price closely and turns quickly.",
    "When price stays above a rising EMA 9, the stock has strong momentum right now.",
    "Day traders use it to ride fast moves: stay in while candles close above it, get out when one closes below.",
    "Because it turns so fast, it gives many false signals in choppy markets.",
  ),
  ema21: indicatorGuide(
    "EMA 21 (exponential moving average)",
    "A medium-speed average of the last 21 candles that favors recent candles. A popular trend line for day traders.",
    "EMA 9 above EMA 21: short-term momentum is up. EMA 9 crossing below EMA 21: momentum is fading.",
    "Traders buy pullbacks to the EMA 21 in an uptrend, or use the 9/21 cross as an entry or exit signal.",
    "Crosses come after the move has started, so you will never catch the exact bottom or top.",
  ),
  bollinger: indicatorGuide(
    "Bollinger Bands",
    "A middle line (the 20-candle average) with a band above and below it, set by how much price has been swinging.",
    "Price near the upper band is high compared with usual; near the lower band, low. Narrow bands mean a quiet market; wide bands mean a wild one.",
    "Some buy near the lower band expecting a bounce. Others wait for a squeeze (very narrow bands), which often comes before a big move.",
    "In a strong trend, price can ride along one band for a long time, so touching it is not by itself a reason to bet against it.",
  ),
  vwap: indicatorGuide(
    "VWAP (volume-weighted average price)",
    "The average price everyone has paid today, with busy candles counting more. It starts over each morning, so use it on 1m–1h candles.",
    "Price above VWAP: buyers are in control today. Below VWAP: sellers are.",
    "Day traders buy when price holds above VWAP and treat it as a line to sell or cover against. Big funds use it to judge whether they got a good price.",
    "It is a today-only line, so it means nothing on the 1D chart.",
  ),
  rsi: indicatorGuide(
    "RSI 14 (relative strength index)",
    "A number from 0 to 100 in the panel below the chart that compares the size of recent up moves with recent down moves (14 candles).",
    "Over 70 is called overbought (price rose fast); under 30 is called oversold (price fell fast). Around 50 is neutral.",
    "Some buy when RSI climbs back above 30 after being oversold, and sell when it drops back below 70.",
    "Overbought does not mean it must fall: in a strong uptrend RSI can stay above 70 for a long time.",
  ),
  macd: indicatorGuide(
    "MACD (moving average convergence divergence)",
    "In the panel below the chart: a blue MACD line (fast average minus slow average), an orange signal line, and bars showing the gap between them.",
    "Blue line above orange, with bars growing: upward momentum is building. Blue below orange: downward momentum.",
    "The blue line crossing above the orange is a common buy signal; crossing below, a sell signal. Crossing above zero confirms an uptrend.",
    "It is built from averages, so its signals come late, and in a sideways market they flip back and forth.",
  ),
  patterns: indicatorGuide(
    "Candle patterns",
    "Marks one, two, or three candles whose shape hints that buyers or sellers are taking over: hammers, shooting stars, engulfing candles, dojis, harami, morning and evening stars, three white soldiers, and more. The Practice page's cheat sheet draws all 17.",
    "Green arrow below a candle: a bullish pattern (buyers stepping in). Red arrow above: bearish (sellers stepping in). Grey dot: a doji, where buyers and sellers were even.",
    "Patterns matter most at a level you already care about, like a hammer right on the SMA 50 or a Fib line after a drop.",
    "A pattern alone is a weak signal. Wait for the next candle to confirm it before trading.",
  ),
  events: indicatorGuide(
    "Earnings & events",
    "Flags on the chart for the big scheduled news: an E above each day a stock moved on its earnings report (with how much it moved), and Fed, CPI, and Jobs flags below the days those reports came out.",
    "A big candle with a flag on it was probably caused by that news, not by the chart pattern. Several big E moves in a row mean the stock usually jumps on earnings.",
    "Traders look back at how a stock reacted to past reports before holding it through the next one, and many avoid opening new trades right before a Fed decision or CPI report.",
    "The E flag sits on the first day of trading after the report, which for an after-the-close report is the next morning. Funds like SPY have no earnings, only the economic flags. Fed, CPI, and jobs dates go back to January 2026.",
  ),
  volumeProfile: indicatorGuide(
    "Volume profile",
    "Bars on the right edge of the chart showing how many shares traded at each price, counting only the candles you can see. The longest bar, in yellow with a dashed line, is the price where the most trading happened.",
    "Long bars are prices many traders bought or sold at, so they care about them. Short bars are thin spots: prices the stock passed through quickly. Zoom or scroll and the bars follow what's on screen.",
    "Traders watch the busiest prices as support and resistance: a falling stock often slows at a long bar, and a stock that breaks through a thin spot often moves fast to the next long bar.",
    "Each candle's volume is spread evenly over its high-to-low range, since the data doesn't say exactly where each trade happened. With only a few candles in view the bars mean little.",
  ),
};

export type OrderTerm =
  "orderType" | "stopLoss" | "takeProfit" | "positionSize";

/** Explanations for the order ticket, with examples using the stock on screen. */
export function orderGuide(
  term: OrderTerm,
  symbol: string,
  price: number,
): Guide {
  const below = formatMoney(price * 0.95);
  const above = formatMoney(price * 1.1);
  const limit = formatMoney(price * 0.98);
  const now = formatMoney(price);
  switch (term) {
    case "orderType":
      return {
        title: "Market or Limit?",
        points: [
          {
            heading: "Market",
            text: "Buys or sells right away at the current price. Use it when getting in or out now matters more than the exact price.",
          },
          {
            heading: "Limit",
            text: "You name the price. A buy fills only at your limit or lower; a sell only at your limit or higher. If price never gets there, nothing happens.",
          },
          {
            heading: "Example",
            text: `${symbol} is ${now}. A market buy fills now at about ${now}. A limit buy at ${limit} waits, and fills only if ${symbol} dips to ${limit}. Waiting orders appear under the Open orders tab, where you can cancel them.`,
          },
          {
            heading: "Watch out",
            text: "A limit order can miss the move entirely if price runs away without coming back to your price.",
          },
        ],
      };
    case "stopLoss":
      return {
        title: "Stop loss",
        points: [
          {
            heading: "What it is",
            text: "A price where the app sells automatically to stop a losing trade from getting worse. You decide your biggest loss before you enter.",
          },
          {
            heading: "Example",
            text: `You buy 10 ${symbol} at ${now} with a stop loss at ${below}. If ${symbol} falls to ${below}, your shares are sold and you lose about ${formatMoney(price * 0.05 * 10)} instead of riding it lower.`,
          },
          {
            heading: "Where to put it",
            text: "Below the price for a buy, above it for a short. Many traders put it just past a level that would prove them wrong, like under a recent low or a moving average.",
          },
          {
            heading: "Watch out",
            text: "A fast drop can fill a little below your stop. Too tight a stop gets hit by normal wiggles. After you buy, a red Stop line on the chart can be dragged to move it.",
          },
        ],
      };
    case "positionSize": {
      const stop = price * 0.98;
      const shares = Math.floor(1000 / (price - stop));
      return {
        title: "Risk per trade (position size)",
        points: [
          {
            heading: "What it is",
            text: "Instead of guessing how many shares to buy, decide how much of your account you're willing to lose if the stop is hit. The calculator works out the shares.",
          },
          {
            heading: "Example",
            text: `With $100,000 and 1% risk, you can lose $1,000. Buying ${symbol} at ${now} with a stop at ${formatMoney(stop)} risks ${formatMoney(price - stop)} a share, so the size is ${shares} shares. If the stop is hit, you lose about $1,000, not more.`,
          },
          {
            heading: "Why traders do it",
            text: "Every trade risks the same amount, so one bad trade can't sink the account. A wider stop means fewer shares; a tighter stop, more.",
          },
          {
            heading: "Watch out",
            text: "Many traders risk 0.5% to 2% a trade. A fast move can fill past your stop and lose a little more than planned.",
          },
        ],
      };
    }
    case "takeProfit":
      return {
        title: "Take profit",
        points: [
          {
            heading: "What it is",
            text: "A price where the app sells automatically to lock in a gain, so you don't have to watch the screen or talk yourself out of selling.",
          },
          {
            heading: "Example",
            text: `You buy ${symbol} at ${now} with a take profit at ${above}. If ${symbol} rises to ${above}, your shares are sold and the gain is yours.`,
          },
          {
            heading: "Where to put it",
            text: "Above the price for a buy, below it for a short. With a stop loss too, the ticket shows your risk/reward: aim to win at least twice what you risk.",
          },
          {
            heading: "Watch out",
            text: "Price may turn just before reaching it. After you buy, a green Target line on the chart can be dragged to move it.",
          },
        ],
      };
  }
}
