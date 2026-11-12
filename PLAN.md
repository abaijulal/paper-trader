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

- 2026-11-03: Start here checks off from real trades: lessons 3–5 finish when the account shows you did it (bought and sold, placed a limit order, bought with a stop loss), not on Try it, and say what will check them off. A Challenges section under the lesson has five goals with progress bars (5 trades with a stop, close at a target, 3 different stocks, hold a day, win 3), counted from stock trades on any page; a notice pops up wherever you are when one finishes. Start over counts only trades after it. Advait asked for lessons and challenges with checkmarks that update; Advait bought SPY with a stop and saw lesson 5 check off and the stop challenge at 1 of 5. 155 tests pass.

- 2026-11-03: Beginner / Advanced switch in the top bar. Beginner adds a guide card under the top bar on every page but Start here (what the page is for and how to use it) plus up to two pieces of advice from your own trades (no trades yet, no stop losses lately, only one stock, most of the account in one stock, losses bigger than wins, too few trades to trust Analysis), updated as you trade; each page's card can be hidden. Advanced is the app unchanged. Advait asked for a guided beginner mode that keeps the advanced parts; Advait switched modes on Trade and saw the card come and go. 164 tests pass.

- 2026-11-03: Watchlist on Trade: a column on the right (like TradingView) with each stock's last price and today's change, refreshed every 5 seconds; click a stock to open its chart (the one shown is highlighted), add a ticker at the bottom, hover to remove. The Watchlist button in the chart toolbar hides or shows it. Shares one list with the Ideas page. Advait chose the right column over a tab under the chart; Advait clicked AAPL, added a ticker, and saw it on Ideas. 168 tests pass.

- 2026-11-03: Price alerts: set one from a new Alerts tab under the Trade chart or the 🔔 on a watchlist row (opens the tab with the stock and its price filled in). The app decides "rises to" or "falls to" from today's price. Waiting alerts show as a dotted yellow line on the chart and a 🔔 in the watchlist; when the price gets there a notice pops up on any page and the alert moves to "Went off" (the last 10 are kept until cleared). Checked in the background every 4 seconds while the app is open. Claude saw SPY and AAPL alerts go off, one while on Sentiment; Advait set one on SPY and saw it go off. 175 tests pass.

- 2026-11-03: Position size calculator on the order ticket: under Stop loss, set Risk per trade (1% by default, remembered) and the ticket shows how many shares would lose that much at the stop, capped by available cash; Use fills Shares. Works for shorts (stop above the price) and has an ⓘ. Claude checked it on SPY at $754.35 with a $745 stop: 106 shares risking $991.10. Committed before Advait tried it, at Advait's request to move on. 180 tests pass.

- 2026-11-03: Revenge-trade guard: before a new trade (not a closing one), a "Take a breath" card appears if you closed a loss in the last 5 minutes, have 3 losses in a row, or the trade is over 1.5× your usual size soon after a loss. It says why, counts down a minute, and offers Cancel trade or Place it anyway. Analysis adds a line comparing the win rate of trades opened within 15 minutes of a loss with other times. Claude checked it with a fake loss on a backed-up account, then restored it. Advait approved it from the description; the live loss case waits for market hours.
- 2026-11-03: Less clutter on Trade: Risk per trade is a plain row instead of a box inside the ticket, and the watchlist's Add box sits right under the list instead of at the bottom of the column. Advait asked to tidy without changing the look much.

- 2026-11-03: "What if" review on the Log: closing stock trades get a What if? link that opens that day's 1-minute chart (5-minute for trades 30–60 days old) with Bought/Sold arrows and what other exits would have made: held 30 minutes or an hour longer, held to the close, the best and worst price later that day, and waiting for the trade's target or stop. Each says how much better or worse than the real exit, with a one-line takeaway. Claude checked it on a real SPY trade. Advait tried it and it worked.

- 2026-11-03: Practice tab, Guess the next candle: a random popular stock and day from the last 5 years, 60 daily candles with the name and dates hidden and prices scaled so the last close is 100 (so the price can't give it away). Guess Higher or Lower for 5 trading days later; the answer reveals the next 5 candles, the stock, the date, and the move, with a marker where you guessed. Score, streak, and best streak are saved. Claude played rounds with live data. Advait tried it and it worked.

- 2026-11-03: Drawing lines on the Trade chart: a Lines button opens a small menu: Trend line (click two candles), Flat line (one click, for support or resistance), Undo last line, Delete all. Lines are saved per stock; flat lines show on every candle size, trend lines on the candle size they were drawn on, and lines hide during bar replay. Clicks snap to the candle's high or low like the Fib. The Fib button is now just "Fib" (full name in its tooltip) so the toolbar fits on one row. Claude drew both kinds, reloaded, switched candle sizes, undid, and redrew a Fib. Advait tried it and it worked.

- 2026-11-03: Practice extras: a Reset score link (needs a second click) and a Candle cheat sheet side panel next to the game: how a candle reads, single-candle shapes (big green/red bodies, hammer, shooting star, doji), two- and three-candle patterns (engulfing, three in a row), and whole-chart tips (trend, support/resistance, volume). Each has a small drawing; a test checks the drawings are what the chart's Candle patterns indicator would label. Advait asked for both.

- 2026-11-03: Practice answers explain themselves: after each guess, "What the chart showed" lists the trend (vs the 20- and 50-day averages), candle patterns on the last 3 candles, and the Ideas page's top signals for that day, each tagged Up/Down/Neutral and marked ✓ or ✗ by whether it was right, with a one-line summary. "Market background" gives SPY's move over the same 5 days and the VIX fear gauge that day. Advait asked for pattern and news context; past headlines aren't available from the data source, so the market move and VIX stand in. Advait checked it.

- 2026-11-03: Daily chart in Practice: a Daily / Endless switch. Daily #N (counted from 11/3) is the same mystery chart for everyone that day, picked from the New York date with no server; one guess a day, and reopening shows your result. A Share button copies "Paper Trader Daily #N ✓ · daily streak 3" without the stock name, and Daily has its own days-right and daily-streak stats. Claude played Daily #1 and cleared the result; Advait then played it, shared, and reloaded, and it worked.

- 2026-11-03: Weekly report card: a Stats / Weekly report card switch on Analysis. Each week (Monday–Sunday, New York) is graded A–F on stop losses (share of new trades with a stop), trade size (share risking 2% or less at the stop), revenge trades (same rules as the Take a breath card), and winners vs losers (average win ÷ average loss), with an overall grade, the week's trades, P&L, and win rate, and a tip for the weakest habit. ‹ › steps through past weeks. Claude checked it on this week's real trades; Advait tried it and it worked.

- 2026-11-03: Spot the pattern, a third Practice mode (Daily / Endless / Patterns): a real 5-year chart with one candle marked and four pattern names to choose from. Questions come from the chart's own pattern detector, picking the pattern name first so dojis don't crowd out the rest. The answer gives the cheat sheet's explanation, reveals the next 5 days, and says whether the pattern worked that time; its own score and streak. Claude played rounds with live data; Advait tried it and it worked.

- 2026-11-03: Beat the bot: a third Analysis view (Stats / Weekly report card / Beat the bot). Pick a rule-following bot (Dip buyer: RSI under 30; Breakout chaser: new 1-hour high; Trend follower: EMA 9 crosses above EMA 21), each with a target, stop, and time limit. It trades the first 10 watchlist stocks with $10,000 a trade on today's real 5-minute candles, using the Strategies backtester, so its result is the same whenever you look. The scoreboard compares your account's change today with the bot's P&L, lists the bot's trades and how each ended, and keeps a weekly win/loss tally. When the market is closed it shows the last trading day. Claude ran all three bots on today's prices; Advait tried it and it worked.

- 2026-11-03: Time machine tab: pick one of six famous stretches (2022 bear market, NVIDIA's 2023 AI boom, Meta's comeback, Tesla's rebound, the 2024 election rally, the April 2025 tariff shock), each with a setup that doesn't give away the ending. Start with $10,000 and a month of context, then buy or sell at each day's close and step with Next day, Skip 5 days, or Play. Shows your value, cash, holding, and buy-and-hold, with arrows for your trades. At the end: you vs buy-and-hold, days in the market, and what really happened. Runs are saved if you leave. The price server now also serves 10 years of daily candles so the oldest stretch keeps its context. Claude played the 2022 run to the end and loaded all six; Advait tried it and it worked.

- 2026-11-04: Mood tags and a pre-trade checklist on the order ticket (inside Exit plan & setup): tap how you feel (Confident, Calm, Nervous, FOMO, Bored, Revenge) and tick four items. "Stop loss is set" and "Reward is at least 2× the risk" tick themselves from the stop and target; "The trend agrees" and "I'm calm, not chasing a loss" are yours. Shows "n of 4" and never blocks a trade. Both are saved on the opening trade (limit orders too); Analysis adds By mood and By checklist tables, and the Log shows "Felt FOMO · Checklist 2/4". Claude bought and sold 1 SPY with a backed-up account, then restored it; Advait tried it and it worked.

- 2026-11-05: "What if I'd invested" calculator, a second view on the Time machine tab (Famous stretches / What if I'd invested): pick a stock, an amount, once or every month, and a start date in the last 10 years. Shows what it would be worth today, the money put in, and the gain, a chart of value against money kept as cash, and for single stocks the same plan in SPY for comparison. Uses daily closes and fractional shares; dividends and fees aren't counted (the page says so). Claude checked SPY $100/month since 2017 and NVDA $1,000 in 2020; Advait tried it and it works well.

- 2026-11-05: P&L calendar, a fourth Analysis view (Stats / Weekly report card / Beat the bot / Calendar): a Monday-first month grid with each day's realized P&L, colored green or red (stronger for bigger days), a grey dot for days with trades but nothing closed, weekly totals, the month's P&L, green and red days, best and worst day, ‹ › months, and click a day to list its trades. Days use New York time. Tested (5 tests) and checked empty in the browser; Advait opened it after resetting his account, so a colored day hasn't been seen yet.

- 2026-11-05: "How to read a candle" pop-up on Practice: a button next to the cheat sheet opens a labeled drawing of a green and a red candle (open, close, high, low, body, upper and lower wick) with four short points on what green/red, the body, and the wicks mean. Opens by itself once on the first Practice visit; closes with ✕, Esc, or a click outside; fits phone screens. Advait asked for it to explain candle basics and tried it; he didn't follow "buyers/sellers stepping in", so a "Wicks as a story" box now walks through a $100 → $90 → $99 day (long lower wick) and a $100 → $110 → $101 day (long upper wick). Advait read it and said it makes sense.

- 2026-11-05: Compare stocks on the Trade chart: a Compare button (next to Indicators) adds up to 3 tickers as colored lines over the main stock, the price axis switches to % change from the left edge, and a legend shows each stock's move. Same candle size as the chart, refreshed every 30 seconds, remembered after reload, hidden during bar replay; × removes one and the axis goes back to dollars. Toolbar button padding trimmed slightly so everything stays on one row. Claude compared AAPL with AMD and SPY on 1m and 1D. Advait tried it and it worked.

- 2026-11-05: Stock screener, a second view on Ideas (Ideas / Screener): checks 40 popular stocks plus the watchlist on daily candles and filters them with chips (RSI under 30 / over 70, above or below the 200-day average, above the 50-day, volume 2× normal, up or down 2% today, within 3% of the 52-week high or low; opposites untick each other). The table shows price, today's change, RSI, distance from the 50- and 200-day averages, volume, and distance from the 52-week high; click a column to sort, a row to open its chart. Reuses the Ideas page's signal numbers; results are kept 5 minutes; Rescan refreshes. Claude checked filters, sorting, and opening MCD with live data. Advait tried it and it worked.

- 2026-11-05: 17 candle patterns and a Hard mode. The detector learned 12 more (inverted hammer, hanging man, bullish/bearish marubozu, bullish/bearish harami, piercing line, dark cloud cover, morning/evening star, three white soldiers, three black crows), each checked against the trend before it so look-alikes like hammer vs hanging man get the right name; a harami check runs last so a hammer inside the last candle keeps its name. The cheat sheet draws all 17 in One / Two / Three candles sections with "after a rise/drop" tags (tested against the detector). Spot the pattern has Normal (5 patterns, marked candle, 4 choices) and Hard (all 17, no marker: click the candle where the pattern finishes among the last 6, then pick from 6 names that always include the look-alike), with separate scores. On the Trade chart only the 8 newest patterns get short labels so long charts stay readable. Advait asked for harder practice and more patterns, tried Hard, and it worked.

- 2026-11-05: Risk dashboard, a fifth Analysis view (… / Calendar / Risk): invested share, cash, long vs short, what you'd lose if every stop hit, worst drop from a peak and how far below the peak you are now; bars by holding and by sector (over 25% flagged; sectors from a built-in list of ~60 popular stocks, others "Other"); options value shown as fully at risk; market sensitivity (beta against SPY over ~6 months, weighted by value, shorts counting against) in plain words; and a What to watch list (concentration, missing stops, one sector over half, stops risking over 5%, 5%+ below peak). Fetches fresh prices when opened. Claude checked it with a test account holding NVDA with a stop and a TSLA short without one; Advait tried it with his own holdings and it worked.

- 2026-11-06: Seasonality, a third view on Ideas (Ideas / Screener / Seasonality): type a stock (SPY by default) to see 12 month tiles with the average move and up-years over the last 10 years (green/red tint, this month outlined), weekday bars growing from a middle line, and a summary of the best and worst months and how this month usually goes. Uses 10 years of daily closes; unfinished months are left out. Claude checked SPY (best November, worst September) and NVDA. Advait tried it and it worked.

- 2026-11-06: Multi-chart layout on Trade: a 1 / 2 / 4 switch next to the stock name. The main chart keeps every tool and the order ticket; extra charts are plain candles with their own ticker box, candle size, today's change, and a Trade this button that loads them into the main chart. 4 makes a 2×2 grid with the main chart top-left; layout and extra stocks are remembered; on phones they stack. The main chart's legends moved inside its own cell so they don't land on an extra chart. Claude checked 1, 2, and 4 and Trade this with AMD. Advait tried it and it worked.

- 2026-11-09: Badges: a Badges section on Start here with 15 badges in four groups (Trading: first trade, first stop, target hit, first short, 10 trades; Discipline: 5 stops in a row, an A week, a 4-of-4 checklist; Practice: 3-day Daily streak, 10 right in Endless, a Hard pattern right; Explorer: beat a bot, finish a Time machine stretch, beat buy-and-hold there, open What if). Earned ones show in color, locked ones say how to earn them; a notice pops up on any page when one is earned (the first check when the app opens is quiet). Earned badges stay earned. Time machine and What if now record when they're finished or used. Claude checked a trade with a 4-of-4 checklist popping up By the book. Not yet tried by Advait.

- 2026-11-09: Friday predictions, a fourth Practice mode (Daily / Endless / Patterns / Predict): type a stock (its live price fills in) and lock in where it will close this Friday, up to 5 a week, one per stock, until Friday's 4 PM close in New York (then next week's opens). After Friday the app looks up the real close (Thursday's if Friday is a holiday) and rates each guess: Bullseye within 0.5%, Great 1%, Good 2%, Close 5%, else Miss, plus whether the direction was right. Scores show scored guesses, average miss, and bullseyes. Also fixed the Normal / Hard switch staying visible in Daily mode. Claude checked locking a guess, refusing a duplicate, and scoring a test guess against last Friday's real SPY close. Not yet tried by Advait.
- 2026-11-09: Options strategy builder: a Chain / Strategy builder switch on the Options page. Pick a straddle, strangle, bull call spread, bear put spread, covered call, or iron condor; strikes start near today's price and each leg fills with the live bid or ask. Shows the legs, what you pay or collect, max profit, max loss (or "No limit"), breakevens, a "Bets on" line, and the combined payoff chart. Straddles and strangles (buy-only) can be placed in one click, all legs or none; strategies that sell options are study-only because the account can't sell options. Claude checked the numbers by hand in tests, placed a straddle, and checked that a too-big order places nothing. Not yet tried by Advait.
- 2026-11-09: Market map on the Sentiment page: about 50 popular stocks grouped by sector like Finviz's heatmap, green or red by today's move (full color at ±3%), best sector first, with a one-line summary (how many are up, strongest and weakest sector). Hover for the name and price; click a stock to open its chart. Refreshes every 30 seconds while the page is open. Claude checked it with live prices and the click to the chart. Not yet tried by Advait.
- 2026-11-09: Weekly review card at the top of Home: a look back at last week (Monday to Sunday) with P&L, trades, win rate, the report card's overall grade, best and worst trade, the habits graded C or lower with their numbers, and one thing to work on this week. "Full report card" opens that week on Analysis; "Got it" hides the card until the next week. Hidden when last week had no trades. Claude checked it with the test account's real trades, the report link, and Got it. Not yet tried by Advait.
- 2026-11-12: Fixed the 4 bugs from the 11/10 agent run. The unknown-ticker error (ZZZZQ) now clears when you change pages. The Analysis Beginner tips count option trades like the stats beside them. The stop stat is relabeled "Stock trades with a stop" with a count, like "50% (1 of 2)", since options can't carry a stop. The SMA legend follows the replayed candles. Claude checked all four in the browser; 3 new tests. Advait checked the ZZZZQ fix.
- 2026-11-12: Trailing stops. The ticket's exit plan has a Price / Trail $ / Trail % switch; a trail starts its stop that far from the fill price (for limit orders, the real fill) and moves it up behind each new high (down for shorts), never back. The chart line reads "Trail $0.50" and the Stop column "$759.23 · trails $0.50"; the toast says "Trailing stop hit". Dragging the stop line fixes it in place; changing only the target keeps it trailing. Not in bar replay. 7 tests; Claude checked it live on SPY, and Advait tried it (the line followed SPY up and held on dips).
- 2026-11-12: Guide page (second link in the sidebar): every feature in the app as a booklet. A cover, a contents page with page numbers, then 14 chapters (Getting started through Sentiment, plus Trading terms) on cream paper pages, turned with Previous / Next or the arrow keys; each chapter has a Go to link that opens that page, and the booklet reopens where you left off. Content lives in src/guideBook.ts; a test fails if a sidebar page has no chapter. Advait tried it (Contents → Trade: placing orders → trailing stops).
- 2026-11-12: Beginner levels. Beginner mode now hides features and unlocks them from real stock trades: Level 1 First steps (Start here, Guide, Home, Trade, Log; chart, Shares, Stop loss, Buy/Sell), 2 Chart tools after a buy and sell (Indicators, watchlist, limit, take profit, Practice), 3 Trader after 3 trades with a stop (Analysis, trailing stops, lines, Fib, alerts, sizing, setup/mood/checklist, What if?, weekly review), 4 Explorer after 5 closed trades (Ideas, Sentiment, Time machine, Strategies, replay, Compare, multi-chart). Options and shorting are Advanced only. Home has a Next unlock card, a popup announces each level, locked tools keep their saved settings, and links to locked pages land on Home. Advanced is unchanged. 7 tests; Advait tried it (reset, Beginner, buy and sell SPY, Chart tools unlocked, Advanced back to normal).
- 2026-11-12: Bracket orders. A limit order with a stop and target now shows them: an Exits column in Open orders, dotted "Stop (on fill)" and "Target (on fill)" lines on the chart that can't be dragged, a "Bracket set" message when it fills, and "Your target/stop is cancelled" when the other exit hits. The behavior itself already worked; it just wasn't visible. Added to the Guide. 4 tests; Claude checked a live SPY bracket fill, and Advait tried it.
- 2026-11-12: Earnings calendar. A new /api/earnings route reads each stock's next earnings date from Yahoo's quote data (sharing the Options page's cookie-and-crumb session), cached 30 minutes. Home has an "Earnings coming up" card (your stocks and watchlist, next 2 weeks, before open / after close / estimated, "You own it"), watchlist rows get a yellow E, and the Trade ticket warns above Buy within 7 days. Funds like SPY have none. Beginner shows the card from level 2. Added to the Guide. 7 tests; Claude checked NVDA (Nov 17, after close) and SPY live, and Advait tried it.

## Next

Next time:

0. Advait tries the weekly review card (Home), the Market map (Sentiment page), Badges, Friday predictions, and the Options strategy builder (Options → Strategy builder → pick Iron condor, then Straddle → Place strategy).
0. Decide on half-cent fills, the two clocks, and the unreproduced leads in the 11/10 report.
0. When Advait wants it: the first scripted browser check (golden week on the weekly review card); see Validation plan.
0. Maybe later: Option 2 for strategies, letting the account sell options (with collateral) so spreads, covered calls, and condors can be placed.
0. Advait wants more features before putting the app online (11/4).
0. Advait tries the position size calculator (SPY, stop a few dollars below, Risk 1%, press Use) and, during market hours, the revenge-trade card (take a small loss, then press Buy right away).
1. Advait tries what's new since the Ideas/Sentiment pages: the ticket (stop, target, limit, setup, Short / Buy to cover), dragging the stop line, Indicators on the chart (including Candle patterns: is it too busy?), the payoff diagram on Options, and bar replay.
2. Advait adds a Gemini key to `.env` (still empty) and tries the AI coach and headline scoring.
3. Advait tries Ideas and Sentiment.
4. Host on Vercel so classmates can open a link (needs Node 22 and a Vercel account).
5. Ideas for later: keep a history of replay sessions and include them in Analysis; replay for options.

Later ideas: trailing stops in bar replay, keyboard shortcuts, a real name.

## Validation plan

(2026-11-10) The goal: know a feature works without taking anyone's word for it, Claude's included. A feature counts as checked when it has all three:

1. **Unit tests that catch planted bugs.** Break the code on purpose; if the tests still pass, they're missing something. (The weekly review tests missed 3 of 7 until new tests were added on 11/10.)
2. **A browser run against answers worked out first.** Expected numbers are written down before the app is opened, so the app can't shape them.
3. **Advait tries it** and says whether it shows what he expected.

### Advait's checks list (11/10)

From a brainstorm with Claude and ideas traded with classmates. **First this week: an agent drives the real app**, because Advait wants a user to go through the whole experience so every feature gets tried.

- **Agent-written tests**
  - Regression tests in CI (a classmate's idea): run the tests after every change, including the weekly review card's trade count, P&L, win rate, best/worst ranking, and "Got it" staying closed. _Planned, see below._
  - Plant bugs to test the tests: change calculations and filters on purpose (reverse the ranking, include all-time trades) and check that a test fails for each one. _Done by hand for the weekly review, 11/10._
  - Mutation testing: a tool such as Stryker makes many such changes and reports which ones no test catches. _Not started._
- **Agent-built simulators**
  - Scripted golden-week browser check: load fixed trades, open Home, check every value on the card against answers worked out first, click Got it, reload, and check again. _Not built._
  - Rules across random trade histories: hundreds of random weeks, checking that win rate is valid, P&L adds up, best and worst are in order, and Home agrees with Analysis. _Not built._
- **Agent-built instrumentation**
  - Debug log: a hidden page or export that records trades and the review numbers worked out from them, so a wrong number can be traced back to its inputs. _Not built._
- **Agent as a user**
  - Real app vs answers worked out first: seed a made-up week with known results, then have an agent compare the Home card's totals, ranking, and win rate with them. _Done once by hand, 11/10._
  - Agent drives the real app (a classmate's idea): it clicks and types through the app with realistic actions and reports what appears, changes, and fails, especially on Home and Log. **First run done 11/10**, see the run log below.
- **Adversarial agent**
  - Attack the app: an agent tries to break features with odd or hostile inputs, such as partial sells and option trades mixed with ordinary trades, and reports failures. _Not started._
- **Cross-agent review**
  - Second AI reviews the change (a classmate's idea): a second model or a fresh session gets the change and its requirements, without the builder's context, and looks for wrong behavior or missing checks. _Planned, see below._
  - Independent edge-case check: a fresh agent works out expected results on its own for daylight saving changes, UTC dates, and late Sunday trades. _Not started._
- **Other**
  - Advait compares Home with the trade log: the Nov 2–8 trade count and P&L against the Log page, and the card staying closed after a reload. _Waiting on Advait._

### Run log

- **2026-11-10, agent drives the real app:**
  - **Setup:** a fresh agent got only the feature descriptions, started as a brand-new user, and had live prices.
  - **Result:** 92 checks; 63 pass, 6 fail, 22 confusing, 1 couldn't check.
  - **What held up:** Home, Log, and Analysis agreed on cash, P&L, and trade count at every step of buy, partial sell, limit order, short, options, and reloads.
  - **Claude reproduced 4 bugs:**
    - The ZZZZQ error never clears.
    - The Beginner tip counts 3 closed trades when there are 6.
    - "Trades with a stop" leaves out options.
    - The SMA legend shows the live value during replay.
  - **Explained, not bugs:** half-cent fills that the screen rounds, and two clocks (Central time in the Log, New York time on the chart).
  - **Not reproduced:** the squeezed Trade chart.
  - **Full report:** `docs/validation/2026-11-10-agent-drives-app.md`.

### Agent drives the real app in a browser (suggested by Advait's partner, 11/10)

An agent opens the running app and uses it the way a person would: clicking, typing, reading what's on screen. It doesn't call the code directly. This catches what unit tests can't, like the Sharpe bar bug on 11/2 (see Problems).

How it works in this app:

- **Start the app** with `npm run dev` and open it in a browser the agent controls: the Claude app's browser pane, or Playwright for repeatable scripts.
- **Set up the data.** Everything is saved in the browser, so a run starts by loading a fixture account into `paper-account-v1`, setting `paper-tour-seen-v1` so the tour doesn't cover the page, and clearing card dismissals such as `paper-weekly-review-v1`.
- **Freeze what moves.** Live Yahoo prices and today's date change every run, so number checks use recorded `/api/chart` and `/api/quotes` responses and a fixed clock. Live-price runs only check that pages load and update.
- **Compare and keep a record.** Each step passes or fails against the expected values, with a screenshot saved so Advait can look back later.

Two kinds of run:

- **Scripted** (Playwright, run with one command before commits): the same steps every time, cheap and repeatable. First scripts:
  - Golden week: the weekly review card numbers, "Got it", and a reload.
  - Buy and sell SPY with a stop, then check that Log, Analysis, and the weekly card agree.
- **Exploratory:** a fresh agent is given only what a feature should do (from this file) and is not shown the code. It uses the app, writes down what it expects before each check, and reports anything that surprises it. This catches confusing screens and cases nobody wrote down. Its findings become scripted checks. Results differ from run to run, so it isn't a pass/fail gate.

Cases to probe first: the week right after the clocks changed (Nov 1), trades late on a Sunday night (New York and UTC fall on different dates), option trades mixed into the weekly review, and partial sells.

What it can't check: whether Advait finds a feature useful, market-hours behavior (the revenge-trade card, market map refresh) unless the market is open, the Gemini features until there's a key, and the hosted version until it's on Vercel.

### A second AI reviews the change (suggested by Advait's partner, 11/10)

Before a commit, a different AI reads the change and looks for bugs. Unlike the browser agent, it reads the code instead of running the app, so it can find cases nobody has tested yet.

How it works in this app:

- **When:** after a feature passes its tests and its browser run, before it's committed.
- **What the reviewer gets:** the diff (`git diff`) and the feature's description from this file, meaning what it should do and what must not change. It does **not** get Claude's explanation of the code, so it can't take that explanation on trust.
- **Who reviews:**
  - A fresh Claude agent that hasn't seen this conversation, using the Claude Code `/code-review` command or a subagent. Cheap, and can run on every feature.
  - A different model for features where a wrong number would matter, such as P&L, grades, option payoffs, and stops. A different model has different blind spots.
- **What it must report:** each problem as a concrete case: "with these trades, the card shows X but should show Y." Vague style comments don't count.
- **Checking the reviewer too:** findings aren't trusted either. Each one becomes a failing unit test or browser check first. If that check passes on unchanged code, the finding was wrong and is dropped. If it fails, the bug is fixed and the test stays as a regression test.

Where it helps most here: time zone and date code (New York vs UTC, the clock change), money math (rounding, short positions, options counted in contracts), and code that copies rules from another page (the weekly card reusing the report card).

What it can't check: whether the screen looks and feels right (the browser run and Advait cover that), whether a feature is useful, and anything outside the diff it was shown. Two models can also share the same wrong idea, so a clean review adds evidence but doesn't prove the change is right.

### Automated regression tests in CI (suggested by Advait's partner, 11/10)

CI ("continuous integration") means GitHub runs the checks itself on every push, on a clean computer. A test that used to pass and now fails is a regression: something that worked broke. CI catches it even when nobody remembered to run the tests, and the result doesn't depend on anyone saying "tests pass".

How it works in this app:

- **Set up:** one file, `.github/workflows/test.yml`, tells GitHub Actions to install from `package-lock.json` (`npm ci`), run `npm test`, and run `npm run build`. Not created yet.
- **When:** on every push to `main`. A green check or red X shows next to each commit on GitHub, and a failure sends an email.
- **What it runs at first:** the 335 unit tests and the build (which also catches TypeScript errors). None of the tests use the network, so they run the same on GitHub as on the laptop.
- **What it adds later:** the scripted browser checks (see above), run with a headless browser against recorded prices and a fixed clock, never live Yahoo data, which changes every run and can fail for reasons that aren't bugs.
- **Regression tests:** every bug that's fixed gets a test that fails without the fix (already the habit; see Problems). CI makes sure those tests keep running forever.
- **Node version to decide:** the laptop runs Node 16 but Vercel needs Node 22. CI could test on both so the app doesn't break when it's hosted.
- **To check first:** the repo belongs to the course's GitHub organization, so GitHub Actions has to be allowed there.

What it can't check: CI is only as good as the tests it runs. Planting bugs (see the first point at the top of this section) shows where the tests are weak. It doesn't run the Gemini features (the key stays out of GitHub), live market-hours behavior, or the exploratory agent, and it can't tell whether a feature is useful.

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

- **2026-11-03: Lessons and challenges check off from the account, not from button presses.** Advait wanted checkmarks that show real progress. Claude's choices: Start over counts only trades after it (otherwise old trades would re-check everything at once), option trades don't count, and finished challenges stay finished even after an account reset.

- **2026-11-03: Beginner mode only adds help; nothing is hidden.** Advait wanted the advanced parts kept for now, with Beginner as a help feature beyond the ⓘ buttons. Claude's choices: the app starts in Advanced, the switch sits in the top bar (no Settings page), the card is one strip above every page so it can't break the Trade and Options layouts, advice comes from fixed rules (no AI key), and turning Beginner on again brings back hidden cards.

- **2026-11-03: One watchlist for Ideas and Trade (Claude's choice).** Adding a stock on either page adds it on both, so there's one list to keep. Shown by default; the column narrows on smaller laptops and moves under the ticket on phones.

- **2026-11-03: Alerts only fire while the app is open (Claude's choice).** Like stops and targets, there's no server to watch prices, so an alert passed while the app was closed goes off when it's reopened. Watchlist prices now feed the shared price store too, so alerts, stops, and limits on watchlist stocks are checked every 5 seconds.

- **2026-11-03: Tried and dropped a Monte Carlo indicator.** It drew 1,000 simulated futures from the stock's own past moves as a fan of faint paths after the last candle, with a summary bar under the chart. It worked, but Advait didn't like the shadow look on the chart, so it was removed before committing.

- **2026-11-03: The revenge-trade card only slows you down; it never blocks (Claude's choice).** Place it anyway works right away, and closing trades are never held up, so it can't stop you cutting a loss. Rules are fixed (5 minutes after a loss, 3 losses in a row, 1.5× usual size within 30 minutes of a loss).

- **2026-11-03: Market background instead of past news (Claude's choice, Advait agreed).** The app's news feed only has today's headlines and Advait didn't want new data services, so the after-guess context uses SPY's move that week and the VIX level, both from the existing price data.

- **2026-11-03: The daily chart is picked from the date, not a server (Claude's choice).** Seeding the pick with the New York date gives every browser the same stock and day, so classmates can compare results without accounts or hosting. Practice opens on Daily; the share text leaves out the stock so it doesn't spoil the chart.

- **2026-11-03: The bot is worked out from real candles, not run live (Claude's choice).** Replaying the day's 5-minute candles with the backtester means the bot needs no server, can't miss trades while the app is closed, and shows the same result for everyone who has the same watchlist.

- **2026-11-05: Sectors come from a built-in list (Claude's choice).** The price service doesn't give a stock's sector and Advait wanted no new data services, so ~60 popular stocks are mapped by hand; anything else shows as "Other".
- **2026-11-09: Strategy builder places only buy-only strategies (Advait chose Option 1).** The account can't sell options, so spreads, covered calls, and iron condors are for studying their payoff; straddles and strangles can be placed. Option 2 (selling options with collateral) was set aside for later because it changes the account rules.

- **2026-11-09: Market map tiles are all the same size (Claude's choice).** Finviz sizes tiles by company value, but the price service doesn't give it and Advait wanted no new data services; equal tiles keep every ticker readable.

- **2026-11-10: Add an agent that drives the real app to the validation plan.** Suggested by Advait's partner. Claude's choices: scripted Playwright runs as the repeatable check, an exploratory agent that hasn't seen the code to find surprises, and recorded prices plus a fixed clock so number checks give the same answer every run. Not built yet; Advait chose "Not now" for the scripted check on 11/10.

- **2026-11-10: Add a second AI review to the validation plan.** Suggested by Advait's partner. Claude's choices: the reviewer sees the diff and the feature description but not Claude's explanation, a different model reviews money and grading code, and every finding has to fail a test before anyone acts on it. Not started yet.

- **2026-11-10: Add CI regression tests to the validation plan.** Suggested by Advait's partner. Claude's choices: GitHub Actions (the code is already on GitHub), unit tests and the build first, browser checks only with recorded prices, and no live data or Gemini key in CI. Open question: test on Node 16, 22, or both. Not set up yet.
- **2026-11-12: Beginner mode hides features instead of only adding help.** Advait wanted Beginner "less cluttered and very UI simple and easy", unlocking features as the learner learns, with Advanced kept as it was. Advait picked 4 levels (over a faster 3) unlocked by real trades, not by pressing buttons. Levels are worked out from the account rather than saved, so resetting the account starts over at Level 1.
- **2026-11-12: Earnings dates from Yahoo's quote data.** It's the same source and session the Options page already uses, so no new account or key; one request covers up to 20 stocks. Advait chose a Home card plus watchlist tags plus a ticket warning, over a ticket warning alone or a separate page.

## Problems

- **2026-10-26: Dev server stuck on an error page** after several quick restarts while server files changed; restarting `npm run dev` fixed it.
- **2026-10-26: Options side panel in the wrong place.** It inherited the Trade page's `grid-area`, which created an extra grid cell; reset to `auto` on the Options page.
- **2026-11-02: Sharpe bar called break-even trades "Strong".** With the market closed, two $0 trades had no spread, and the code treated zero spread as the top of the bar. The unit tests passed; driving the app caught it. Zero spread now gives 0 when trades broke even; a regression test covers it.
- **2026-11-03: What if put trades at the end of the day.** The server labels candles with New York clock time written as UTC (so the chart axis reads 9:30–4:00), but trades are stored in real time, so a 12:58 sale was compared with candles 5 hours off. Trade times are now converted to the New York clock before comparing (handles daylight saving); a regression test covers it.
- **2026-11-06: "Today's change" was wrong on 5m, 15m, 1h, and 1D charts.** Yahoo's chartPreviousClose is the close before the chart's whole range, so on a 5-day chart "today" meant 5 days and on 1D it meant a year (AAPL showed +27% "today"). Found while building the extra charts. The server now uses the previous trading day's last close from the candles, falling back to Yahoo's number for one-day charts; a regression test covers it.
- **2026-11-10: Weekly review tests missed 3 of 7 planted bugs.** Counting a break-even trade as a win, and putting B or C habits on the wrong side of the "slipped" list, all left the tests passing. The code was right (a browser run with a break-even trade showed a 33% win rate, as expected), but nothing would have warned of a change. New tests catch all 7.
- **2026-11-12: Replay indicators read live prices.** Starting replay while a 2-second live price check was still loading let that check land afterward and append today's candles to the replayed day, so the SMA legend (and later replay candles, which were older) went wrong. The check now drops its answer once replay is active. The legend also only redrew on live quotes, so replay steps now redraw it. During this check, replay candles once sat in the right third of the chart.
- **2026-11-12: The "squeezed chart" (F1) is still unreproduced.** Claude tried replay (start, step 30, exit and restart at once), changing candle size and leaving Trade before the data arrived, and searching SPY. Every time the chart filled its width. Both sightings (the agent's and Claude's) happened with the Claude app's browser pane hidden, and a hidden pane gave the page 1 animation frame a second instead of ~60. The chart library draws on those frames, so it was probably a half-drawn frame, not an app bug. No code changed. Advait has never seen it in their own browser, so it is closed; reopen it if it ever shows up there.
- **2026-11-12: Guide page wouldn't show, and Strategies status messages went missing.** The new page reused the id `page-guide`, which the Beginner card already had, so opening Guide hid every page. A new test that every id in index.html is unique also found `strategy-status` on both the Options strategy builder and the Strategies page; the Strategies page's messages were going to the hidden Options element. Renamed both (`page-booklet`, `strategies-status`).
