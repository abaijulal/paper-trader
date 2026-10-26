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

## Next

All the pages Advait asked for on 2026-10-26 are built.

1. Advait adds a Gemini key to `.env` and tries the AI coach (Analysis) and headline scoring (Sentiment).
2. Advait tries Ideas and Sentiment.
3. Host on Vercel so classmates can open a link (needs Node 22 and a Vercel account).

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

## Problems

- **2026-10-26: Dev server stuck on an error page** after several quick restarts while server files changed; restarting `npm run dev` fixed it.
- **2026-10-26: Options side panel in the wrong place.** It inherited the Trade page's `grid-area`, which created an extra grid cell; reset to `auto` on the Options page.
