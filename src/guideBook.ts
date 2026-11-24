/**
 * The Guide booklet: every feature in the app, one chapter per area. When a
 * feature is added, add it here too (a test checks every page has a chapter).
 */

export interface GuideFeature {
  name: string;
  /** One or two short sentences: what it does and how to use it. */
  text: string;
}

export interface GuideChapter {
  id: string;
  title: string;
  /** The app page the chapter's "Go there" link opens (a route like "trade"), if any. */
  page?: string;
  intro: string;
  features: GuideFeature[];
}

export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: "start",
    title: "Getting started",
    page: "learn",
    intro:
      "Paper Trader is a practice account: $100,000 of pretend money and real market prices, so you can learn to trade without risking anything.",
    features: [
      {
        name: "First-visit tour",
        text: "Five cards walk through the Home page the first time you open the app. The ? button in the top bar plays it again.",
      },
      {
        name: "Start here lessons",
        text: "Five short lessons, in order: paper trading, tickers, a first trade, limit orders, and stops and targets. Try it opens the right page, and the trading lessons check off only when your account shows you did it.",
      },
      {
        name: "Challenges",
        text: "Five goals with progress bars, such as 5 trades with a stop or 3 winning trades, counted from your real trades on any page.",
      },
      {
        name: "Badges",
        text: "15 badges in four groups (Trading, Discipline, Practice, Explorer). Earned ones show in color, and a notice pops up the moment you earn one.",
      },
      {
        name: "Beginner / Advanced switch",
        text: "Beginner starts simple (5 pages, a plain chart and ticket) and unlocks more in 4 levels as you trade: Chart tools after your first buy and sell, Trader after 3 trades with a stop, Explorer after 5 closed trades. Home shows your next unlock, and each page gets a short guide card. Advanced shows everything.",
      },
      {
        name: "Market clock",
        text: "The top bar counts down to the next market event in New York time: the open, the close, or the end of pre-market or after hours. It knows weekends, market holidays, and the 1 PM early closes. The dot turns green while live prices are streaming.",
      },
      {
        name: "Paper accounts",
        text: "The 👤 button in the top bar keeps separate paper accounts, like one for day trading and one for options. Each has its own $100,000, trades, account-value chart, and stats; create, rename, switch, or delete them there. Your watchlist, alerts, plans, lessons, and badges are shared.",
      },
      {
        name: "ⓘ explanations",
        text: "Every indicator and the order ticket's Market, Limit, Stop loss, and Take profit have an ⓘ button that explains them with the stock on screen.",
      },
    ],
  },
  {
    id: "home",
    title: "Home",
    page: "home",
    intro: "Your whole account at a glance.",
    features: [
      {
        name: "Account value",
        text: "Cash plus what everything you hold is worth now, with today's change, open and realized profit, and a chart of your account over time.",
      },
      {
        name: "Market tiles",
        text: "Live S&P 500, Nasdaq, Dow, and VIX (the fear gauge).",
      },
      {
        name: "Positions and recent trades",
        text: "Live cards for each stock and option you hold, and your latest trades. Click a stock to open its chart.",
      },
      {
        name: "Weekly review card",
        text: "Each Monday: last week's P&L, trades, win rate, grade, best and worst trade, habits that slipped, and one thing to work on. Got it hides it until next week.",
      },
      {
        name: "Today's recap",
        text: 'On days you trade: the day\'s P&L, trades and wins, whether your plan held, how it compares with your average day, best and worst trade, mistakes ticked, and one thing to work on tomorrow. It reads "Today so far" during market hours. Hide puts it away until the next day.',
      },
      {
        name: "Monthly goals",
        text: "Set up to 3 goals for the month in the account you're in: realized P&L, win rate (counted after 10 closed trades), a stop on every stock trade, days every plan rule kept, or the biggest loss on one trade. Bars fill from your trades: green on track, yellow close, red behind; the gray mark is an even pace. Analysis → Month shows how they ended, and next month you can copy them in one click.",
      },
      {
        name: "Today's plan",
        text: "Write your rules before trading: which stocks, which setup, how many trades, the most to lose on one, and a stop on every trade. Each rule is checked off or marked broken from your real trades that day. Below it, the last two weeks of plans show as ✓, ✗, or · with your streak of days on plan.",
      },
      {
        name: "Customize Home",
        text: "The Customize Home button hides cards you don't use and moves the rest up or down. Reset to default puts everything back.",
      },
      {
        name: "Sounds",
        text: "A click when an order fills, a rising chime for a winning close, a low note for a losing one, and a short tune for a badge or challenge. The Sound button in the top bar turns them off.",
      },
      {
        name: "Earnings coming up",
        text: "Stocks you own or watch that report earnings in the next 2 weeks, soonest first, with the day and whether it's before the open or after the close. Watchlist rows get a yellow E, and the Trade ticket warns when a stock reports within a week.",
      },
      {
        name: "Market events coming up",
        text: "Fed rate decisions, inflation reports, and jobs reports in the next 30 days, with the New York time. Within 3 days of one, it warns you if you hold anything, because prices can jump the moment it comes out.",
      },
    ],
  },
  {
    id: "chart",
    title: "Trade: the chart",
    page: "trade",
    intro:
      "A TradingView-style chart with live candles. Search any ticker in the top bar to open it.",
    features: [
      {
        name: "Live candles",
        text: "1m, 5m, 15m, 1h, and 1D candles with volume, refreshed every 2 seconds. − / + zoom, Fit shows everything.",
      },
      {
        name: "Trend strip",
        text: "Under the toolbar: the trend on 5m, 1h, and 1D candles (▲ Up, ▼ Down, or ◆ Sideways) and whether they agree. Up means price is above its rising 20-candle average, which is above the 50. Hover a candle size for why.",
      },
      {
        name: "Earnings & events",
        text: "Indicators → Earnings & events: an E flag with the move on each past earnings reaction, and Fed, CPI, and Jobs flags on the days those reports came out.",
      },
      {
        name: "Anchored VWAP",
        text: "Lines → Anchored VWAP, then click a candle: a line of the average price paid since then, with its value in the legend. Up to 3 per stock; Lines → Delete all removes them.",
      },
      {
        name: "Indicators",
        text: "SMA 20/50/200, EMA 9/21, Bollinger Bands, and VWAP on the candles; RSI and MACD in panels below; a legend with current values.",
      },
      {
        name: "Candle patterns",
        text: "An Indicators option that labels 17 patterns, such as hammers and engulfing candles: green arrows below are bullish, red above are bearish, grey dots are dojis.",
      },
      {
        name: "Fibonacci retracement",
        text: "Click a high and a low (it snaps to candles) to draw the levels. Drag the 0% and 100% lines, or type exact prices and pick levels in its settings.",
      },
      {
        name: "Drawing lines",
        text: "Lines → Trend line (two clicks) or Flat line (one click, for support and resistance). Saved per stock.",
      },
      {
        name: "Compare",
        text: "Add up to 3 tickers as colored lines; the axis switches to % change so you can see which moved most.",
      },
      {
        name: "Multi-chart layout",
        text: "The 1 / 2 / 4 switch shows extra charts beside the main one, each with its own ticker; Trade this moves one into the main chart.",
      },
      {
        name: "Watchlist",
        text: "The right column lists stocks with live prices; click one to open it, add tickers at the bottom. Shared with the Ideas page.",
      },
      {
        name: "Price alerts",
        text: "Set one from the Alerts tab or a watchlist 🔔. A dotted yellow line marks it, and a notice pops up on any page, with two quick pings if Sound is on, when the price gets there. Tick Repeat to have it go off every time the price crosses the level, after crossing back; the list counts how many times.",
      },
      {
        name: "Indicator alerts",
        text: "In the Alerts tab, set When to RSI crosses a level or Price crosses an average, pick 5-minute or daily candles, and get a notice when RSI rises above or falls below your level, or the price crosses the 9 or 21 EMA or the 20, 50, or 200 SMA. Checked about once a minute. Repeat works here too.",
      },
      {
        name: "Notes on stocks",
        text: "Under the stock's name on Trade, + Add note saves one line about why you're watching it (up to 140 characters). It shows each time you open the stock, and as 📝 in the watchlist (hover to read it). Save an empty note to remove it. Notes are shared by all your paper accounts.",
      },
      {
        name: "News",
        text: "The News tab under the chart lists recent headlines about the stock on screen. Click one to read it in a new tab.",
      },
      {
        name: "About",
        text: "The About tab under the chart says what the company is (sector, industry, a short description) and its key numbers: market cap, P/E, dividend, beta, average volume, and how much is sold short, each explained in a line, plus where today's price sits in its 52-week range.",
      },
      {
        name: "Keyboard shortcuts",
        text: "Press ? on the Trade page (or the Keys button) for the list: number keys change the candle size, B and S jump to the Buy and Sell buttons, Esc closes panels.",
      },
    ],
  },
  {
    id: "orders",
    title: "Trade: placing orders",
    page: "trade",
    intro:
      "The order ticket beside the chart. Every order uses the live price and the paper account.",
    features: [
      {
        name: "Market and limit orders",
        text: "Market buys or sells now. Limit waits until the price reaches yours, even after a reload, and shows as a line you can drag.",
      },
      {
        name: "Bracket orders",
        text: "Give a limit order a stop and a target: Open orders and the chart show both before it fills, both are set when it fills, and when one is hit the other is cancelled.",
      },
      {
        name: "Stop loss and take profit",
        text: "Set them under Exit plan & setup. Red and green lines on the chart can be dragged; the position closes by itself when the price gets there, on any page.",
      },
      {
        name: "Trailing stops",
        text: "Pick Trail $ or Trail % above the stop box. The stop starts that far from your fill and moves up behind each new high (down for a short), never back. Dragging it fixes it in place.",
      },
      {
        name: "Short selling",
        text: "Sell a stock you don't own to short it; the button says Short, and Buy to cover closes it. Stops go above the price for shorts.",
      },
      {
        name: "Position size calculator",
        text: "Set Risk per trade (1% by default) and the ticket works out how many shares lose that much at your stop. Use fills it in.",
      },
      {
        name: "Setup, reason, and mood",
        text: "Tag each trade with a setup (Breakout, Pullback…), a one-line why, and how you feel, so Analysis can show what works for you.",
      },
      {
        name: "Pre-trade checklist",
        text: "Four checks: trend, stop set, reward at least 2× risk, calm. The stop and reward ones tick themselves. It never blocks a trade.",
      },
      {
        name: "Take a breath",
        text: "Right after a loss, a losing streak, or an oversized trade, a card explains why to slow down and counts down a minute before you can place it anyway.",
      },
    ],
  },
  {
    id: "replay",
    title: "Trade: bar replay",
    page: "trade",
    intro:
      "Practice day trading on a past day, candle by candle, without knowing what comes next.",
    features: [
      {
        name: "Pick a day",
        text: "Replay on the chart toolbar picks a day (1m candles for the last 30 days, 5m and 15m for 60) and hides everything after the open.",
      },
      {
        name: "Play and step",
        text: "Play at 1× to 12×, Step one candle, or press Space and →. Indicators follow the replayed candles.",
      },
      {
        name: "Practice trades",
        text: "Buy, sell, short, and cover with a stop and target on a separate $100,000 practice balance, with a summary at the end of the day. The stop can be a price or a trail in dollars or percent that follows each new high candle by candle.",
      },
      {
        name: "Replay history",
        text: "Every session with a trade is saved. Analysis → Replays lists them with practice P&L and win rate, next to your live win rate.",
      },
      {
        name: "Options in replay",
        text: "Open Options on this stock in the Replay panel to buy or sell a call or put on the replayed day. Prices are estimates worked out from the replayed stock price, and they count in the practice balance.",
      },
    ],
  },
  {
    id: "options",
    title: "Options",
    page: "options",
    intro:
      "Calls and puts on real option chains. Options can lose all their value quickly, so get comfortable with stocks first.",
    features: [
      {
        name: "Option chain",
        text: "Calls on the left, puts on the right, for every expiration: bid, ask, volume, open interest, implied volatility, and delta, with in-the-money rows shaded.",
      },
      {
        name: "Chain filters",
        text: "Above the chain, Strikes shows only strikes within 5%, 10%, or 20% of the price, and Delta 0.15 to 0.85 leaves out contracts so far from the price they barely move. The count says how many strikes are showing, and your choice is remembered.",
      },
      {
        name: "Unusual activity",
        text: "Above the chain, contracts that traded at least twice as many today as were open before (and at least 500; for funds like SPY, also 2% of everything traded at that expiration, so only standouts show), skipping contracts that expire today or tomorrow, biggest first, with the volume against open interest. Their volume is outlined in the chain, and clicking one opens it in the ticket.",
      },
      {
        name: "Expected move",
        text: "Above the chain, the move options price in by the chosen expiration: the at-the-money call plus put, shown as ± dollars and percent with the range it gives. The earnings card on Home and the About tab on Trade show it through the next report, next to how much the stock actually moved after its last 4 reports, and say whether options expect more or less than usual.",
      },
      {
        name: "Your options, added up",
        text: "A line under Your options (and Your positions on Home) adds up every option you hold: dollars gained per $1 rise in each stock, counting your shares too; dollars lost (or earned, if you sold) per day as time passes; and dollars per 1-point rise in volatility.",
      },
      {
        name: "What if…",
        text: "Under Your positions on Home and Your options on Options, a slider for each stock you hold, from −20% to +20%. It shows what your account would make or lose if the stock closed there tomorrow, with options re-priced a day closer to expiring, and the total if every move happened together.",
      },
      {
        name: "Option ticket",
        text: "Click a price to see the cost, breakeven, and Greeks. Buy at the ask, sell to close at the bid. Expired options settle by themselves.",
      },
      {
        name: "Selling options",
        text: "Sell a contract you don't own to collect its premium. Cash is set aside as collateral: the strike × 100, or only the gap between strikes when a bought option protects it, or nothing for a call covered by 100 shares. Buy to close ends it; the most you can make is the premium.",
      },
      {
        name: "Payoff diagram",
        text: "Profit or loss at expiration across stock prices, a dashed line for today, and the breakeven. Hover to read the numbers.",
      },
      {
        name: "Strategy builder",
        text: "Straddle, strangle, bull call and bear put spreads, covered call, and iron condor with live prices, max profit and loss, breakevens, and a combined payoff chart. Custom builds your own from up to 4 legs (buy or sell, call or put, any strike). Place strategy fills every leg at once, and the strategy then shows as one card under Your options with its combined profit, Close all, and Roll out (pick a later expiration and keep the strikes or move them up or down, and see what the roll costs before confirming).",
      },
    ],
  },
  {
    id: "log",
    title: "Log",
    page: "log",
    intro: "Every trade you've made.",
    features: [
      {
        name: "Trade history",
        text: "All trades with setup, reason, and automatic fills marked (stop, target, limit). Filter by stock, by side, by setup (both the buy and the sell that closed it), and by mistake ticked in a review.",
      },
      {
        name: "Trade reviews",
        text: "Review on any closed trade lets you write what you'd do the same or differently and tick mistakes such as chasing the entry or moving your stop. Reviews show under the trade, collect on Analysis under Your trade notes, and Your mistakes adds up what each mistake has cost you.",
      },
      {
        name: "Download as a spreadsheet",
        text: "Two buttons at the top of the Log save your trades as a CSV file for Excel, Numbers, or Google Sheets: every buy and sell, or one row per closed trade with entry, exit, P&L, hold time, and your review.",
      },
      {
        name: "What if?",
        text: "On a closing stock trade, opens that day's chart and shows what holding longer, holding to the close, or waiting for your target or stop would have made.",
      },
      {
        name: "Reset",
        text: "Starts the account over at $100,000. It needs a second click, so one stray click can't wipe it.",
      },
    ],
  },
  {
    id: "analysis",
    title: "Analysis",
    page: "analysis",
    intro: "How your closed trades went, and what to work on.",
    features: [
      {
        name: "Monthly report",
        text: "Analysis → Month: pick a month for a one-page report of realized P&L, trades closed, win rate, average win and loss, profit factor, best and worst trades, setups, costliest mistakes, and plan days kept. Print prints just the report.",
      },
      {
        name: "Stats",
        text: "Win rate, P&L, profit factor, average win and loss, hold times, best and worst trade, and breakdowns by type, stock, time of day, setup, mood, and checklist.",
      },
      {
        name: "Sharpe bar",
        text: "A Losing / Weak / Decent / Strong bar that moves after every closed trade; click it for what it means and tips from your trades.",
      },
      {
        name: "Stop habits",
        text: "Share of stock trades with a stop, how trades ended, average loss with and without a stop, and how trades right after a loss went.",
      },
      {
        name: "Weekly report card",
        text: "Each week graded A–F on stop losses, trade size, revenge trades, and winners vs losers, with a tip.",
      },
      {
        name: "Beat the bot",
        text: "Race a rule-following bot (Dip buyer, Breakout chaser, or Trend follower) trading today's real candles.",
      },
      {
        name: "P&L calendar",
        text: "A month grid with each day's profit in green or red, weekly totals, and best and worst days. Click a day for its trades.",
      },
      {
        name: "Risk dashboard",
        text: "How much is invested, what you'd lose if every stop hit, drawdown, and bars by holding and sector, with anything over 25% flagged.",
      },
      {
        name: "AI coach",
        text: "Sends your closed trades to Gemini, which describes your strategies, patterns, and habits to try. Needs a Gemini key.",
      },
    ],
  },
  {
    id: "future",
    title: "Future",
    page: "future",
    intro:
      "Where your next trades could take your account if you keep trading the way you have.",
    features: [
      {
        name: "Monte Carlo",
        text: "Replays your next 50, 100, or 250 trades 1,000 times, each trade picked at random from your real closed stock trades. A band shows where 8 of 10 runs end, with the middle run and a few single runs; Run again reshuffles. Needs 10 closed stock trades.",
      },
      {
        name: "Chances",
        text: "The chance you end up, the middle, bad (worst 10%), and good (best 10%) outcomes, and the chance of losing half your account along the way.",
      },
    ],
  },
  {
    id: "strategies",
    title: "Strategies",
    page: "strategies",
    intro:
      "Write a trading plan in plain words and see how it would have done.",
    features: [
      {
        name: "Plans in plain words",
        text: "Up to five plans using RSI, moving averages, EMA or MACD crosses, Bollinger Bands, or breakouts, plus a stop, target, and max hold. The app shows how it read each one.",
      },
      {
        name: "Backtest",
        text: "Tests each plan on one or five years of daily candles for up to 10 stocks, side by side, with results by stock.",
      },
      {
        name: "Loopholes",
        text: "Flags weak spots, such as too few trades, buy-and-hold doing better, or one trade carrying the result.",
      },
    ],
  },
  {
    id: "ideas",
    title: "Ideas",
    page: "suggestions",
    intro: "Stocks worth a look, and why.",
    features: [
      {
        name: "Signals",
        text: "Scans your watchlist and holdings for RSI extremes, golden and death crosses, MACD crosses, 52-week highs and lows, volume spikes, and big moves. Each card says what could go wrong.",
      },
      {
        name: "Screener",
        text: "Filters 40 popular stocks plus your watchlist with chips like RSI under 30, above the 200-day average, or volume 2× normal.",
      },
      {
        name: "Seasonality",
        text: "How a stock usually does each month and weekday over the last 10 years.",
      },
      {
        name: "Movers",
        text: "Today's top gainers, top losers, and most active US stocks from Yahoo Finance, with price, move, and volume. A note flags heavy volume and very cheap stocks. Click one to open its chart, or its ☆ to add it to your watchlist (★ means it's already there; click again to remove it).",
      },
    ],
  },
  {
    id: "time",
    title: "Time machine",
    page: "time",
    intro: "Trade through history, and see what investing would have done.",
    features: [
      {
        name: "Famous stretches",
        text: "Six real stretches, such as the 2022 bear market and NVIDIA's 2023 boom. Start with $10,000, trade at each day's close, and compare with buy-and-hold.",
      },
      {
        name: "What if I'd invested",
        text: "Pick a stock, an amount, once or monthly, and a start date to see what it would be worth today, with SPY for comparison.",
      },
    ],
  },
  {
    id: "practice",
    title: "Practice",
    page: "practice",
    intro: "Quick games to train your eye on charts.",
    features: [
      {
        name: "Trade the open",
        text: "A random busy stock on a random day from the last month: the first 30 minutes play as 1-minute candles, one a second (Pause, Faster). Buy, Sell / Short, or Close all with $100,000; anything still held closes at 10:00. Your P&L is the score, then the rest of the day appears. Your best five rounds are kept.",
      },
      {
        name: "Guess the next candle",
        text: "A mystery chart with the name and dates hidden: guess Higher or Lower 5 days later, then see what the chart showed. Endless keeps a score and streak.",
      },
      {
        name: "Daily chart",
        text: "The same mystery chart for everyone each day, one guess, with a Share button and a daily streak.",
      },
      {
        name: "Spot the pattern",
        text: "Name the marked candle pattern from four choices. Hard mode uses all 17 patterns with no marker: find the candle yourself, then pick from six names that include a look-alike.",
      },
      {
        name: "Friday predictions",
        text: "Lock in where up to 5 stocks will close this Friday; after the close each guess is rated from Bullseye down.",
      },
      {
        name: "Candle cheat sheet",
        text: "A side panel of candle shapes and patterns with drawings, plus a How to read a candle pop-up.",
      },
    ],
  },
  {
    id: "sentiment",
    title: "Sentiment",
    page: "sentiment",
    intro: "How the market feels today.",
    features: [
      {
        name: "Fear & greed gauge",
        text: "Built from four measures: VIX, the S&P against its average, sectors above their 50-day average, and stocks against bonds.",
      },
      {
        name: "Market map",
        text: "About 50 big US stocks plus your watchlist (white corner), grouped by sector. Bigger tiles are bigger companies, and color is today's move. Switch to Same size to read every ticker; hover for the price and company value, click to open the chart. Ideas → Heatmap jumps here.",
      },
      {
        name: "Sector heatmap and headlines",
        text: "Today's sector moves, and market headlines that Gemini can score bullish or bearish. Needs a Gemini key.",
      },
    ],
  },
  {
    id: "terms",
    title: "Trading terms",
    intro: "The words this app uses, in one place.",
    features: [
      {
        name: "Candle",
        text: "One bar of the chart: where the price opened, closed, and how high and low it went. Green closed higher, red lower.",
      },
      {
        name: "Stop loss",
        text: "A price where you get out to cap a loss. Set it before you buy.",
      },
      {
        name: "Take profit",
        text: "A price where you lock in a win.",
      },
      {
        name: "Trailing stop",
        text: "A stop that follows the price as it moves your way, so a winner can't turn into a big loss.",
      },
      {
        name: "Limit order",
        text: "An order that fills only at your price or better.",
      },
      {
        name: "Short",
        text: "Selling shares you don't own to profit if the price falls; you buy them back (cover) later.",
      },
      {
        name: "RSI",
        text: "A 0–100 measure of recent moves: under 30 is oversold, over 70 overbought.",
      },
      {
        name: "Moving average",
        text: "The average close over the last N candles, drawn as a line to show the trend.",
      },
      {
        name: "Win rate and profit factor",
        text: "The share of trades that made money, and total won divided by total lost (above 1 means you made money).",
      },
    ],
  },
];

/** Booklet pages: the cover, the contents, then one page per chapter. */
export const COVER_PAGE = 0;
export const CONTENTS_PAGE = 1;
export const FIRST_CHAPTER_PAGE = 2;
export const PAGE_COUNT = FIRST_CHAPTER_PAGE + GUIDE_CHAPTERS.length;

/** The booklet page a chapter is on. */
export const chapterPage = (index: number) => FIRST_CHAPTER_PAGE + index;

/** Keeps a page number inside the booklet. */
export const clampPage = (page: number) =>
  Math.min(PAGE_COUNT - 1, Math.max(0, Math.round(page) || 0));
