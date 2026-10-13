# Voice Journal

Talk about your day for a minute; the app saves it and the AI gives back a rating, a short summary, and a reply. Four screens:

- **Today:** record or type an entry, add quick tags, see your streak and the AI's response. Set a daily calendar reminder.
- **Week:** a recap (average rating, best day, most common tag, a pattern if there is one) and each day's entry.
- **Calendar:** a month of days colored by rating.
- **Ask:** ask questions about your journal, like "Am I happier on gym days?"

See `PLAN.md` for the full plan.

## Run it

You need [Node.js](https://nodejs.org) 16 or newer.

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

## Other commands

- `npm test`: run the tests
- `npm run build`: type-check and build the site into `dist/`
- `npm run format`: format the code with Prettier

## Notes

- Voice-to-text uses the browser's built-in speech recognition (Safari and Chrome; not Firefox). You can always type instead.
- Entries are saved only in the browser on the device you use, not on a server. Asking a question sends your entries to the AI to answer from.
- `server/` holds the `/api/reflect` and `/api/ask` routes. During development they run inside the Vite dev server (see `vite.config.ts`).
- Browsers only allow the microphone on `localhost` or HTTPS, so trying it on a phone will work once the app is hosted.
