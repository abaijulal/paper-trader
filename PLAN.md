# Project Plan

<!-- Claude keeps this file current; see "Keeping PLAN.md" in CLAUDE.md. -->

## The App

**Paper Trader** (placeholder name): a stock trading simulator with a TradingView-style interface. Live market prices, candlestick charts, and a $100,000 paper-money account to practice day trading, options, and strategies without risking real money. Over time it should analyze the strategies Advait tries and the patterns in their trades, suggest ideas, and show market sentiment.

It is for Advait first, to practice trading and learn techniques. A classmate can open it from a link and gets their own paper account in their browser.

(Until 2026-10-26 this project was a voice journal; see Decisions. Its last version is the git tag `voice-journal-final`.)

## Done

- 2026-10-26: Trading screen: ticker search, live candlestick chart with volume (TradingView's lightweight-charts), 1m/5m/15m/1h/1D candles, prices refreshed every 2 seconds, Buy/Sell market orders with $100,000 paper cash, average-cost line on the chart, account value, open and realized P&L, positions table, trade log, reset. Saved in the browser. Checked by Claude in the browser with live AAPL and TSLA data; 17 tests pass. Not yet tried by Advait.

## Next

Advait asked (2026-10-26) for multiple pages. One at a time:

1. Split into pages: **Home** (account value and trade values), **Trade** (live tracker/chart, with zoom in/out buttons), **Log** (trade history).
2. **Options** page.
3. **Analysis** page: the strategies Advait has been trying and patterns in their trades.
4. **Suggestions** page.
5. **Market sentiment** page.

Later ideas: short selling, limit and stop orders, indicators (moving averages, RSI, MACD), watchlist, a real name, hosting on Vercel so classmates can open a link.

## Decisions

- **2026-10-26: Scrapped the voice journal for a stock trading simulator.** Advait wanted to switch to an interactive stock analysis app with a TradingView-like UI, options, and live paper trading. The journal is kept under the git tag `voice-journal-final`.
- **2026-10-26: Paper account lives in the app, not at a broker.** Advait chose this over an Alpaca paper account: each user (including classmates) gets their own $100,000 account in their browser with no sign-up, and the app controls the rules.
- **2026-10-26: Laptop first.** TradingView-style screens fit a laptop; the iPhone can come later.
- **2026-10-26: Web app, Vite + TypeScript, TradingView's lightweight-charts library** for the real TradingView chart look.
- **2026-10-26: Yahoo Finance for market data (Claude's choice).** Free, no API key or sign-up. It is unofficial and could break; Alpaca or Finnhub are the fallback. Fetched by the server route `/api/chart` (the browser can't call Yahoo directly). Prices refresh every 2 seconds rather than tick by tick.
- **2026-10-26: Long only, orders fill when the market is closed (Claude's choices).** No short selling yet. After hours, orders fill at the last price so classmates can try it in the evening; the header says "Market closed".

## Problems

- None yet for the trading app.
