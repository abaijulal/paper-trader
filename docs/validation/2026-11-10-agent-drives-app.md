# Validation run: an agent drives the real app (2026-11-10)

The first check from Advait's list in `PLAN.md` (Validation plan).

## How it was run

- The dev server ran on `localhost:5199`. Before the run, Claude wiped the browser's saved data so the agent started as a brand-new user, and the first-visit tour was showing.
- The market was open, so prices were live (the run started about 11:47 a.m. New York time).
- The tester was a fresh agent that hadn't seen the conversation. It could read only the feature descriptions in `PLAN.md` (The App, Done), not the code or tests.
- It used the app only by clicking, typing, and reading the screen. It couldn't run scripts in the page or read saved data.
- It had to write down what it expected before each action, working from the requirements and numbers already on screen.
- Claude then tried to reproduce each failure and the most important confusing items itself. Each one is labelled below with what happened.

## Result

92 checks: **63 pass, 6 fail, 22 confusing, 1 couldn't check.**

### What held up

- **Core trading loop:**
  - Buy 10 SPY with a stop and target, sell 4, sell 6.
  - A limit order waited, survived a reload, and cancelled.
  - Short 2 TSLA and buy to cover.
  - At every step, cash, realized P&L, trade count, and win rate agreed across Home, Log, and Analysis, and everything was still there after reloads.
  - Final state: 11 trades, realized −$20.57, cash $99,979.43.
- **Options:**
  - Bought a call and sold it.
  - Placed a straddle and closed both legs.
  - Iron condor is study-only, and its max profit, max loss, and breakevens checked out by hand.
- **Beginner help:**
  - The tour.
  - The Beginner/Advanced switch.
  - Start here lessons checked off from real actions.
  - The challenge counters.
- **Analysis views:** Stats, Weekly report card, Beat the bot, Calendar, Risk (empty state). The AI features showed a clear "add a GEMINI_API_KEY" message.
- **Weekly review card:** hidden for a new account with no trades last week, as it should be.
- **Every other page loaded and its main action worked:**
  - Trade chart tools.
  - Strategies.
  - Ideas, Screener, Seasonality.
  - Sentiment gauge (25 = the average of its four measures) and market map.
  - All four Practice modes.
  - Time machine and the What if calculator.
- **Bad input** was rejected with a message: 0 shares, −5 shares, 1,000,000 shares, letters in a number box, and the unknown ticker ZZZZQ in search.

### Failures and confusing items, with Claude's reproduction

| #   | What the agent saw                                                                                                  | Claude's reproduction                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Trade chart opens squeezed into the right quarter with a frozen price label (seen 3 times: SPY, TSLA, QQQ).         | **Not reproduced.** Claude reloaded Trade and opened AMD; the chart was full width and the label followed the price (511.13 → 511.19). It may depend on the pane being hidden or its size. Still open.                      |
| F2  | After the ZZZZQ error, "ZZZZQ: No stock found with that symbol." stays on every page.                               | **Reproduced.** It stayed under the top bar on Log and Analysis after a search from Trade.                                                                                                                                  |
| F3  | Beginner tip on Analysis says "With only 3 closed trades…" above "Closed trades 6 (0 won)".                         | **Reproduced**, same text.                                                                                                                                                                                                  |
| F4  | "Trades with a stop 67%" counts only stock trades, while "Closed trades 6" and "Exits 0 / 0 / 6" count options too. | **Reproduced.** "Trades opened within 15 minutes of a loss" (1 + 2 = 3 trades) also seems to count stocks only. Claude's guess: F3 and F4 share one cause, and some stats leave out options. Not yet confirmed in the code. |
| F5  | During bar replay the SMA 20 legend shows today's live value, not the replayed one.                                 | **Reproduced.** Replaying TSLA on Nov 9 (5m), the legend read "SMA 20 376.22" while the line ended near 360, and it didn't change after 3 steps.                                                                            |
| F9  | Hand-checked totals are off by a cent or two (sell 4 @ $745.84 shows $2,983.34).                                    | **Reproduced, narrower cause.** The saved fills are half-cent prices (745.835, 377.185). The app's P&L is right for those prices, but the screen rounds the price, so hand checks don't match.                              |
| F12 | Log times and chart times differ by an hour.                                                                        | **Explained, not a bug in the numbers.** The laptop is on Central time and the Log uses it. The chart axis uses New York market time on purpose (see Problems, 11/3). Two clocks on screen is confusing.                    |
| F13 | Home account chart starts at 10:47 for an account whose first trade was at 12:25.                                   | **Explained.** 10:47 Central is when Claude wiped the data and a new account opened; the agent's first trade came later. Not a bug.                                                                                         |

These were reported by the agent and **not reproduced by Claude**, so treat them as leads:

- **F6:** the "Straight A's" badge was earned while the report card shows a B.
- **F7:** "Take a breath" appears before the input check for 0 or −5 shares, and the error amount isn't formatted ("costs 168040000.00").
- **F8:** ZZZZQ can be added to the watchlist and to Compare.
- **F10:** you can't close an option leg from "Your options".
- **F11:** the Compare legend disagrees with the axis tags.
- **F14:** the top bar layout shifts on Analysis.
- **F15:** a drawing message from TSLA stays visible on other stocks.
- **Smaller:**
  - Stop line off the chart after buying.
  - Home Recent trades cut off at 1024 px.
  - Options chain header overlaps a row.
  - Testing an empty strategy gives no message.
  - The Predict placeholder conflicts with its error.
  - The What if chart axis.
  - Market-map sector % differ from the sector tiles.

### Not covered

- Alerts firing (the price never crossed).
- Stops and targets filling on their own.
- Holding overnight.
- The weekly review card with last week's trades (checked separately on 11/10).
- Dragging stop and target lines.
- Fib settings.
- Trend lines and undo.
- The 2-chart layout.
- Replay play speeds and its summary.
- Patterns Hard mode.
- Finishing a Time machine stretch.
- Multi-plan strategies.
- Screener sorting.
- Sharpe tips.
- Start over and Reset (left alone on purpose).
- Phone width.
