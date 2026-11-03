# Project Plan

<!-- Claude keeps this file current; see "Keeping PLAN.md" in CLAUDE.md. -->

## The App

**Paper Trader** (placeholder name): a stock trading simulator with a TradingView-style interface. Live market prices, candlestick charts, and a $100,000 paper-money account to practice day trading, options, and strategies without risking real money. Over time it should analyze the strategies Advait tries and the patterns in their trades, suggest ideas, and show market sentiment.

It is for Advait first, to practice trading and learn techniques. A classmate can open it from a link and gets their own paper account in their browser.

(Until 2026-10-26 this project was a voice journal; see Decisions. Its last version is the git tag `voice-journal-final`.)

## Done

- 2026-10-26: Trading screen: ticker search, live candlestick chart with volume (TradingView's lightweight-charts), 1m/5m/15m/1h/1D candles, prices refreshed every 2 seconds, Buy/Sell market orders with $100,000 paper cash, average-cost line on the chart, account value, open and realized P&L, positions table, trade log, reset. Saved in the browser. Checked by Claude in the browser with live AAPL and TSLA data; 17 tests pass. Not yet tried by Advait.

- 2026-10-26: Pages: Home (account value, today's change, account-value chart, live S&P/Nasdaq/Dow/VIX tiles, live position cards, recent trades), Trade (chart with zoom −/+/Fit and a Fibonacci retracement tool that snaps to candle highs/lows), Log (all trades, filter by symbol and side, Reset). Advait tried the Fib and asked for more control.
- 2026-10-26: Fib control: Show/Hide toggle, drag the 0% and 100% lines, settings panel (exact prices, reverse, choose levels including 127.2% and 161.8%). Advait tried it.
- 2026-10-26: Options page: real option chains from Yahoo (calls left, puts right, bid/ask/volume/OI/IV/delta, in-the-money shading, current-price line), all expirations, order ticket with Greeks, cost, and breakeven; buy at the ask, sell to close at the bid; option positions with live marks on Options and Home, in account value and P&L, and in the Log. Expired options settle at intrinsic value. Falls back to Black-Scholes estimates (labeled) if Yahoo blocks the chain. Checked by Claude with live AAPL options; Advait tried it and said everything is good.
- 2026-10-26: Analysis page: stats from closed trades (win rate, realized P&L, profit factor, average win/loss, hold time of winners vs losers, same-day share, best/worst) and breakdowns by type, symbol, and time of entry in New York. An AI coach button sends the closed trades to Gemini, which describes the strategies used, patterns (helping/hurting), and habits to try; the result is saved. Stats checked by Claude with real trades; AI part waits on a Gemini key (the `.env` key is empty). 61 tests pass.
- 2026-10-26: Ideas page: editable watchlist (plus held stocks) scanned on daily candles for RSI oversold/overbought, golden/death crosses, crossing the 50-day average, MACD crosses, 52-week highs/lows, volume spikes, and big moves; each idea card explains the signal and "what could go wrong", with Open chart / Options buttons; a table shows where each stock stands. Checked by Claude with live data.
- 2026-10-26: Sentiment page: a fear & greed gauge from four measures (VIX vs its average, S&P vs its 125-day average, sectors above their 50-day average, stocks vs bonds), live index tiles, a sector heatmap, and market headlines that Gemini can score bullish/bearish with an overall mood. Checked by Claude with live data; AI scoring waits on the Gemini key. 79 tests pass. Ideas and Sentiment not yet tried by Advait.
- 2026-10-26: Exit plans and limit orders: the Trade ticket has Market/Limit, optional stop loss and take profit (with risk/reward shown), a Setup picker, and a one-line "Why?". Held stocks show red Stop and green Target lines on the chart that can be dragged, plus an exit-plan card to type or remove them. Stops, targets, and limit orders fill automatically at the live price on any page (a background check every 4 seconds) and pop up a notice; an Open orders tab lists and cancels limit orders.
- 2026-10-26: Setups in Analysis: win rate and P&L by setup, share of trades with a stop, exits by stop/target/hand, average loss with vs without a stop, most-used setup; the Log shows each trade's setup and reason and marks automatic fills. The AI coach is told about setups and exit plans. Both checked by Claude with live data (a tight stop fired on its own); 93 tests pass. Not yet tried by Advait.
- 2026-10-26: Chart indicators: an Indicators menu on Trade draws SMA 20/50/200, EMA 9/21, Bollinger Bands, and VWAP on the candles and RSI and MACD in panels below, with a legend of current values; recalculated live and remembered.
- 2026-10-26: Options payoff diagram: picking a contract draws profit/loss at expiration across stock prices (green/red), a dashed "today" curve, and markers for today's price and breakeven; hover reads out the numbers.
- 2026-10-26: Short selling: Sell on a stock you don't own shorts it (the button says Short), Buy to cover closes it. Stops go above and targets below for shorts, and fill automatically; limit orders can open or cover shorts. Log labels Short/Cover; Analysis groups Shorts. All three checked by Claude with live data; 106 tests pass. Not yet tried by Advait.
- 2026-10-26: Bar replay: Replay on the Trade toolbar picks a past day (1m candles for the last 30 days, 5m/15m for 60) and shows the previous days plus the day's open with the rest hidden. Play (1×–12×), Step, Space/→ keys; buy, sell, short, and cover with optional stop/target on a separate $100,000 practice balance; stops/targets fill at their own price inside a candle (stop checked first); summary at the end; indicators and Fib work during replay; Exit returns to live. Checked by Claude replaying Oct 22 and 23; 115 tests pass. Not yet tried by Advait.
- 2026-10-27: Candle patterns: a new option in the Trade chart's Indicators panel labels hammers, shooting stars, and bullish/bearish engulfing candles (arrows: green below = bullish, red above = bearish) and marks dojis with small grey dots; off means plain candles. Asked for in the CS 124 "Discuss ideas" lesson: Advait wants to notice patterns on the chart without clutter. 121 tests pass; checked by Claude on a real AAPL day. Committed at Advait's request before they tried it.
- 2026-10-28: Beginner explanations: an ⓘ button next to every indicator in the Indicators panel (what it is, how to read it, how traders use it, watch out) and next to Market/Limit, Stop loss, and Take profit on the order ticket (with an example using the stock and price on screen). Only one is open at a time; it closes on a second click, a click elsewhere, or Esc. From classmate feedback after the 10/27 activity: Nitin got stuck on stop losses and limit orders as a new trader and asked for explanations of indicators and order types. Advait tried it and confirmed Nitin would understand a stop loss from it. 124 tests pass.

- 2026-11-02: Sharpe ratio bar at the top of Analysis: a colored bar (Losing / Weak / Decent / Strong) with a marker that moves after every closed trade; click it for the number, what it means, and up to three tips drawn from the trades (losses bigger than wins, few stop losses, wide swings, low win rate). Per trade (average trade return ÷ spread of returns), so it moves after each trade instead of waiting for weeks of daily data. Built test-first in the CS 124 "Validate what it built" lesson; Advait made a trade and saw it update. Not yet checked while prices move live. 143 tests pass.

- 2026-11-03: Start here page (first link in the rail): five short beginner lessons in order (what paper trading is, stocks and tickers, a first market trade, limit orders, stop loss and take profit), one shown at a time. Each ends with a Try it button that opens Home or SPY on Trade to practice, marks the lesson done, and shows the next one when you come back; progress is saved, and Start over clears it. From the 11/3 group feedback ("add a beginners tab so they're not overwhelmed") and Nitin's 10/27 trouble with stop losses and limit orders. Advait tried lesson 1 and saw the checkmark and the next lesson. 134 tests pass.

- 2026-11-03: First-visit tour of Home: five cards (account numbers, which ticker to start with, the pages including Start here, when a trade counts, where help is) that show once; the ? button in the top bar replays it, and the last card opens SPY. Answers the other first-timer questions from the 10/27 feedback. Built in an earlier session that wasn't saved; checked by Claude clicking through every card.
- 2026-11-03: Strategies page: write up to five plans in plain words (entry on RSI, moving averages, EMA/MACD crosses, Bollinger Bands, or breakouts, plus stop, target, and max hold); the app shows how it read each plan and tests it on one or five years of daily candles for up to 10 stocks, with a side-by-side table, results by stock, and loopholes and weak spots (too few trades, buy-and-hold did better, one trade carried the gains, worst drop). Simulated only, separate from the paper account. Built in an earlier session that wasn't saved; Claude tested an RSI plan on five stocks, and Advait read the weak-spots list and said it made sense. 147 tests pass.

## Next

Next time:

1. Advait tries what's new since the Ideas/Sentiment pages: the ticket (stop, target, limit, setup, Short / Buy to cover), dragging the stop line, Indicators on the chart (including Candle patterns: is it too busy?), the payoff diagram on Options, and bar replay.
2. Advait adds a Gemini key to `.env` (still empty) and tries the AI coach and headline scoring.
3. Advait tries Ideas and Sentiment.
4. Host on Vercel so classmates can open a link (needs Node 22 and a Vercel account).
5. Ideas for later: keep a history of replay sessions and include them in Analysis; replay for options.

Later ideas: short selling, limit and stop orders, indicators (moving averages, RSI, MACD), watchlist, a real name, hosting on Vercel so classmates can open a link.

## Decisions

- **2026-10-26: Scrapped the voice journal for a stock trading simulator.** Advait wanted to switch to an interactive stock analysis app with a TradingView-like UI, options, and live paper trading. The journal is kept under the git tag `voice-journal-final`.
- **2026-10-26: Paper account lives in the app, not at a broker.** Advait chose this over an Alpaca paper account: each user (including classmates) gets their own $100,000 account in their browser with no sign-up, and the app controls the rules.
- **2026-10-26: Laptop first.** TradingView-style screens fit a laptop; the iPhone can come later.
- **2026-10-26: Web app, Vite + TypeScript, TradingView's lightweight-charts library** for the real TradingView chart look.
- **2026-10-26: Yahoo Finance for market data (Claude's choice).** Free, no API key or sign-up. It is unofficial and could break; Alpaca or Finnhub are the fallback. Fetched by the server route `/api/chart` (the browser can't call Yahoo directly). Prices refresh every 2 seconds rather than tick by tick.
- **2026-10-26: Long only, orders fill when the market is closed (Claude's choices).** No short selling yet. After hours, orders fill at the last price so classmates can try it in the evening; the header says "Market closed".

- **2026-10-26: Pages as hash links in one app** (#home, #trade, …) with a TradingView-style left rail. Home is the first page because Advait wants to see account value and live prices first. Each page polls prices only while it's open. Reset moved to the Log page (Claude's choice) so it's harder to hit by accident.
- **2026-10-26: Options from Yahoo's real chains, falling back to Black-Scholes.** Advait chose real chains with the estimate as a fallback. Yahoo's options data needs a cookie and "crumb" token, which the server fetches and reuses. Options are long only (buy to open, sell to close), filled at the ask/bid like a real broker. Greeks are computed with Black-Scholes from Yahoo's implied volatility.
- **2026-10-26: AI for Analysis.** Advait chose Gemini to analyze their trades. The numbers (win rate, hold times, breakdowns) are computed in the browser so they're exact and work without a key; Gemini only interprets them, and is told to cite the numbers and not invent trades. Sells are matched to buys first-in-first-out to get hold times. The `.env` key from the journal turned out to be empty, so the AI needs a new key.

- **2026-10-26: Ideas from chart signals, explained without AI (Claude's choice).** The explanations are fixed plain-words text per signal, so Ideas works without a key, costs nothing, and can't invent claims. Every idea says what could go wrong and the page says these are practice ideas, not advice.
- **2026-10-26: Sentiment gauge from market data, AI only for headlines.** Modeled on CNN's Fear & Greed: four measures each scored 0–100 and averaged, so the gauge is reproducible. Gemini only scores headlines, on a button press, to save the free quota.

- **2026-10-26: Stops and targets fill at the current price, not the exact stop (Claude's choice).** Like a real stop order, a fast move can fill past the stop (the test filled 1 cent below). Exit plans are for stocks only for now; options keep plain buy and sell. Orders are checked whenever prices arrive and by a background check every 4 seconds on any page, so they only fill while the app is open; if the app was closed when the price crossed, the order fills at the price when it's reopened.
- **2026-10-26: Setups as a fixed list plus "Other"** (Breakout, Pullback / dip buy, Fib retracement bounce, RSI oversold bounce, Moving-average cross, MACD cross, Momentum / news), so Analysis can group them; the one-line reason is free text. Advait picked stops/targets and setup tags as the next practice tools because they build trading discipline and make Analysis more useful.

- **2026-10-26: Advait chose more features before hosting.** Claude picked the order (indicators, then payoff diagram, then shorting) from the list it had ranked; Advait can reorder.
- **2026-10-26: Shorting rules (Claude's choices).** Shorting sets aside cash equal to the shares' value (buying power = cash − 2 × short value at entry), so shorts can't exceed the account. A single order can't flip a position from long to short or back. No borrow fees or margin calls, to keep it simple.
- **2026-10-26: Indicators drawn with lightweight-charts v4** using extra price scales stacked under the candles as panels (v4 has no built-in panes).

- **2026-10-26: Replay uses its own practice balance (Claude's choice).** Each session starts at $100,000 and isn't saved, so historical prices never mix with the live account. Inside a candle, the app assumes price went open → the side that hurts the position → the other side → close, so a stop is checked before a target (the cautious guess, since candles don't record the order). Past-day charts skip the live-price stretch on the newest candle, and candles after the chosen day are dropped.
- **2026-10-28: Explanations open inline under the item, one at a time (Claude's choice).** Advait chose to make indicators beginner friendly so the app works for new traders, not only for Advait; order types were added because that is where Nitin actually got stuck. Market and Limit share one ⓘ so a beginner can compare them side by side. The explanations are fixed text, so they need no AI key.

- **2026-11-03: A separate Start here page rather than more help on the Trade screen.** Advait chose a beginner tutorial page so new traders aren't overwhelmed when getting into trading; the busy screens stay as they are. Claude's choices: pressing Try it counts a lesson as done, the link sits at the top of the rail, lessons are fixed text (no AI key needed), and Try it only opens existing pages without changing them.

## Problems

- **2026-10-26: Dev server stuck on an error page** after several quick restarts while server files changed; restarting `npm run dev` fixed it.
- **2026-10-26: Options side panel in the wrong place.** It inherited the Trade page's `grid-area`, which created an extra grid cell; reset to `auto` on the Options page.
- **2026-11-02: Sharpe bar called break-even trades "Strong".** With the market closed, two $0 trades had no spread, and the code treated zero spread as the top of the bar. The unit tests passed; driving the app caught it. Zero spread now gives 0 when trades broke even; a regression test covers it.
