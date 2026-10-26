# Paper Trader

A stock trading simulator with a TradingView-style chart. Search a ticker, watch live candlesticks, and buy and sell with $100,000 of paper money. Your positions, profit and loss, and trade log are saved in your browser.

See `PLAN.md` for the plan and history.

## Run it

You need [Node.js](https://nodejs.org) 16 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Other commands

- `npm test`: run the tests
- `npm run build`: type-check and build the site into `dist/`
- `npm run format`: format the code with Prettier

## Deploy (Vercel)

The site is static (built by Vite into `dist/`), and the market data route is a Vercel function in `api/` that reuses `server/`. With Node 22 or newer, run `npx vercel` from this folder, accept the detected Vite settings, then `npx vercel --prod`.

## Notes

- Market data comes from Yahoo Finance through the `/api/chart` route (`server/marketData.ts`). Locally it runs inside the Vite dev server (`vite.config.ts`). No API key is needed.
- Prices refresh every 2 seconds. Orders fill at the latest price; after market hours, at the last price.
- The account is stored only in this browser (`src/portfolio.ts`). Each person who opens the app gets their own.
- This is a simulator for practice, not financial advice.
