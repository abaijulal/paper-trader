# Voice Journal

Talk about your day for a minute; the app turns it into a journal entry. Coming next: an AI summary, a rating for the day, and patterns across your entries. See `PLAN.md` for the full plan.

## Run it

You need [Node.js](https://nodejs.org) 16 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173 in Chrome or Safari and allow the microphone when asked.

## Other commands

- `npm test`: run the tests
- `npm run build`: type-check and build the site into `dist/`
- `npm run format`: format the code with Prettier

## Notes

- Voice-to-text uses the browser's built-in speech recognition (Safari and Chrome; not Firefox). You can always type instead.
- Entries are saved only in the browser on the device you use, not on a server.
- Browsers only allow the microphone on `localhost` or HTTPS, so trying it on a phone will work once the app is hosted.
