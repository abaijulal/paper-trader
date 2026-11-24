# Paper Trader

A stock and options trading simulator with a TradingView-style chart. Search a ticker, watch live candlesticks with indicators (moving averages, Bollinger Bands, VWAP, RSI, MACD), draw Fibonacci retracements, and trade stocks long or short (market or limit orders, with stop losses and take profits that fill automatically, tagged by setup) and real option contracts, bought or sold with collateral (with a payoff diagram and a strategy builder) using $100,000 of paper money. Bar replay lets you practice on a past day, candle by candle, when the market is closed. A live Home page and trade log track it all; Analysis shows what's working in your trades (with an optional AI coach), Ideas scans a watchlist for chart signals, and Sentiment gauges the market's fear and greed. Everything is saved in your browser.

See `PLAN.md` for the plan and history.

## Run it

You need [Node.js](https://nodejs.org) 16 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

### Connecting the AI coach (optional)

Everything works without setup except two AI features, the coach on Analysis and headline scoring on Sentiment. They use Google's Gemini: get a free key at https://aistudio.google.com/apikey and put it in a file named `.env` in this folder:

```
GEMINI_API_KEY=your-key-here
```

Restart `npm run dev`. `.env` is ignored by git, and only the server routes `/api/analyze` and `/api/score-news` read the key; it is never sent to the browser. On Vercel, add `GEMINI_API_KEY` under the project's Settings → Environment Variables.

## Other commands

- `npm test`: run the tests
- `npm run build`: type-check and build the site into `dist/`
- `npm run format`: format the code with Prettier

## Deploy (Vercel)

Live at **https://paper-trader-zeta.vercel.app** (Vercel project `paper-trader`).

The site is static (built by Vite into `dist/`), and the market data routes are Vercel functions in `api/` that reuse `server/`. The Vercel tool needs Node 18 or newer; this Mac has Node 16, so run it through npx with a temporary Node 22:

```bash
npx -y -p node@22 -p vercel@latest -- vercel deploy --prod --yes
```

The first time, run `npx -y -p node@22 -p vercel@latest -- vercel login` and sign in. The AI coach and headline scoring need `GEMINI_API_KEY` set in Vercel → paper-trader → Settings → Environment Variables (then deploy again).

Two things Vercel is strict about:

- **Imports in `api/` and `server/` end in `.js`** (`from "./marketData.js"`). Vercel runs those files as Node ES modules, which need the extension; without it every route fails with `ERR_MODULE_NOT_FOUND`.
- **Commits need your real email** (`git config user.email`). Vercel refuses to deploy when the newest commit's author isn't on your Vercel account.

## Notes

- Option chains come from Yahoo through `/api/options` (`server/options.ts`), which signs in with a cookie and token; if Yahoo refuses, it returns Black-Scholes estimates labeled "Estimated prices".
- Market data comes from Yahoo Finance through the `/api/chart` and `/api/quotes` routes (`server/marketData.ts`). Locally it runs inside the Vite dev server (`vite.config.ts`). No API key is needed.
- Prices refresh every 2 seconds. Orders fill at the latest price; after market hours, at the last price.
- The account is stored only in this browser (`src/portfolio.ts`). Each person who opens the app gets their own.
- Headlines come from Yahoo through `/api/news` (`server/news.ts`).
- The AI coach sends your closed trades (and headline scoring sends headlines) to Google's Gemini (`server/analysis.ts`). Gemini's free tier may use what it's sent to improve Google's products.
- This is a simulator for practice, not financial advice.
