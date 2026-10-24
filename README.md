# Voice Journal

Talk about your day for a minute; the app saves it and the AI gives back a rating, a short summary, and a reply. Four screens:

- **Today:** record or type an entry, add quick tags (or make your own), see your streak and the AI's response. Edit or delete recent entries, set a daily calendar reminder, and export or import a backup.
- **Week:** a recap with a bar chart of the week's ratings, a share button, patterns across your last 60 days ("On days you worked out, you averaged 8.0, vs 4.8 otherwise"), and each day's entries.
- **Calendar:** a month of days colored by rating, with a month summary; swipe to change months.
- **Ask:** ask questions about your journal, like "Am I happier on gym days?" Past questions are kept.

See `PLAN.md` for the full plan.

## Run it

You need [Node.js](https://nodejs.org) 16 or newer to run it locally (22 to deploy).

```bash
npm install
npm run dev
```

Then open http://localhost:5173 in Chrome or Safari and allow the microphone when asked.

### Connecting the AI (optional)

Without a key, the AI responses and answers are made-up samples, labeled "Sample · AI not connected". To use the real AI, get a Gemini API key at https://aistudio.google.com/apikey and put it in a file named `.env` in this folder:

```
GEMINI_API_KEY=your-key-here
```

Then restart `npm run dev`. `.env` is ignored by git, so the key never ends up on GitHub, and only the server routes in `server/` use it; it is never sent to the browser.

## Deploy (Vercel)

The site is static (built by Vite into `dist/`), and the two AI routes are Vercel functions in `api/` that reuse the code in `server/`.

1. Install the Vercel CLI's requirements: Node 22 or newer.
2. From this folder, run `npx vercel` and sign in; accept the detected Vite settings.
3. In the Vercel project's **Settings → Environment Variables**, add `GEMINI_API_KEY` with your key.
4. Run `npx vercel --prod`. Open the link it prints on your phone, then Share → **Add to Home Screen**.

## Other commands

- `npm test`: run the tests
- `npm run build`: type-check and build the site into `dist/`
- `npm run format`: format the code with Prettier

## Notes

- Voice-to-text uses the browser's built-in speech recognition (Safari and Chrome; not Firefox). You can always type instead.
- Entries are saved only in the browser on the device you use, not on a server. Getting a response sends that entry to Google's Gemini; asking a question sends your recent entries. Gemini's free tier may use what it's sent to improve Google's products.
- `server/` holds the `/api/reflect` and `/api/ask` logic. Locally it runs inside the Vite dev server (see `vite.config.ts`); on Vercel, through `api/`.
- Patterns are counted in the browser (`src/patterns.ts`); the AI only reads each entry for sleep, gym, food, and so on.
- Browsers only allow the microphone on `localhost` or HTTPS, so trying it on a phone will work once the app is hosted.
