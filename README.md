# Paper Trader

A stock and options trading simulator with a TradingView-style chart. Search a ticker, watch live candlesticks, draw Fibonacci retracements, trade stocks and real option contracts with $100,000 of paper money, and track it all on a live Home page and trade log. Everything is saved in your browser.

See `PLAN.md` for the plan and history.

## Run it

You need [Node.js](https://nodejs.org) 16 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

### Connecting the AI coach (optional)

The Analysis page's stats work without setup. Its AI coach uses Google's Gemini: get a free key at https://aistudio.google.com/apikey and put it in a file named `.env` in this folder:

```
GEMINI_API_KEY=your-key-here
```

Restart `npm run dev`. `.env` is ignored by git, and only the server route `/api/analyze` reads the key; it is never sent to the browser. On Vercel, add `GEMINI_API_KEY` under the project's Settings → Environment Variables.

## Other commands

- `npm test`: run the tests
- `npm run build`: type-check and build the site into `dist/`
- `npm run format`: format the code with Prettier

## Deploy (Vercel)

The site is static (built by Vite into `dist/`), and the market data route is a Vercel function in `api/` that reuses `server/`. With Node 22 or newer, run `npx vercel` from this folder, accept the detected Vite settings, then `npx vercel --prod`.

## Notes

- Option chains come from Yahoo through `/api/options` (`server/options.ts`), which signs in with a cookie and token; if Yahoo refuses, it returns Black-Scholes estimates labeled "Estimated prices".
- Market data comes from Yahoo Finance through the `/api/chart` and `/api/quotes` routes (`server/marketData.ts`). Locally it runs inside the Vite dev server (`vite.config.ts`). No API key is needed.
- Prices refresh every 2 seconds. Orders fill at the latest price; after market hours, at the last price.
- The account is stored only in this browser (`src/portfolio.ts`). Each person who opens the app gets their own.
- The AI coach sends your closed trades to Google's Gemini (`server/analysis.ts`). Gemini's free tier may use what it's sent to improve Google's products.
- This is a simulator for practice, not financial advice.
