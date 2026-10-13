# Project Plan

<!-- Claude keeps this file current; see "Keeping PLAN.md" in CLAUDE.md. -->

## The App

A voice journal. At the end of the day you talk for about a minute about how it went, and AI gives back a quick summary, a rating for the day, and a short response. Over weeks, it looks across entries for patterns (sleep, gym, food, mood, productivity) you would not spot yourself.

It is for Advait first: their days are cafe, gym, calorie tracking, homework, extracurriculars, internship applications, music, and bus rides, and they wanted something useful in daily life with AI doing real work. Any student could use it the same way.

## Done

- 2026-10-06: First screen built: record button with live speech-to-text (browser built-in), editable entry box, Save, and a "Past entries" list stored on the device. Typing and saving checked in the browser (survives reload); 4 tests pass. Voice recording not yet tried by Advait.
- 2026-10-13: AI response card (rating, summary, reply) after each save, through a `/api/reflect` server route. Sample responses until the Gemini key is added. Redesigned dark UI, which Advait said to keep. 11 tests pass.

## Next

1. Advait tries the new screens (built 2026-10-13): Week log + recap, mood Calendar, Ask, quick tags, streak, daily reminder.
2. Finish the improvements saved on the `wip-improvements` branch (2026-10-13): edit/delete entries, a bar chart of the week's ratings, a month summary and swipe on the calendar, Ask history, custom tags (☕ Cafe, 🎵 Music, 🚌 Commute, 📝 Applied), longest streak with a celebration at 7/30/100 days. Data logic and tests are done; the screens are not wired up. Bring them in one at a time, checking the app after each, and keep the current UI.
3. **Reminder for Advait: connect the real AI.** Get a Gemini key at https://aistudio.google.com/apikey, paste it after `GEMINI_API_KEY=` in `.env` (never in chat or code), restart `npm run dev`. Until then every response is a labeled sample.
4. Try voice recording on the Mac (Chrome or Safari, http://localhost:5173) and fix anything that is off.
5. Pick a name for the app ("Voice Journal" is a placeholder).
6. Host it on a free service (likely Vercel) so it opens from a link on an iPhone and can be added to the home screen. Needs a newer Node than the installed 16.
7. Pull structured details out of each entry (sleep, gym, food, mood, productivity).
8. Pattern finding across a week or more of entries.

## Decisions

- **2026-10-06: Idea.** Brainstormed many ideas (bus-aware planner, camera rep counter, music tools, scam checker, AI party game, screenshot-to-calendar "second brain", and others). Advait turned down the planner-style ideas as too common, the serious ones (scams, leases) as boring, games as not useful enough, and screenshot capture as too small. They picked the voice journal that finds patterns because it is useful in daily life and the AI does real work. Saved as a backup: a hands-free gym logger that counts reps with the phone's motion sensor, with an optional "beat mode".
- **2026-10-06: Web app, not native iOS.** Advait has an iPhone and a Mac, but Xcode is not installed and macOS 14.3 is too old for current Xcode. A web app runs in iPhone Safari (Add to Home Screen) and classmates can open it from a link. Cost: no automatic Apple Health data (sleep, steps), so for now those come from what you say in the entry. May revisit native later.
- **2026-10-06: Vite + plain TypeScript.** Small, mainstream, and works on the installed Node 16. No UI framework yet; the app is a couple of screens.
- **2026-10-06: Entries stay on the device first.** Journal entries are personal, so they are stored in the browser on the phone, not on a server, until there is a reason to sync.
- **2026-10-06: Collaboration style: Guided, for now.**
- **2026-10-13: Collaboration style: Conversational.** The CS 124 starter dropped Guided; Advait chose Conversational (Claude codes, Advait steers and reviews).
- **2026-10-13: AI response and weekly log come next.** Advait put these ahead of trying voice and naming the app.
- **2026-10-13: Gemini for the AI, sample responses for now.** Advait asked to use a Gemini key rather than a Claude one. The key lives in `.env` and is used only by the `/api/reflect` server route (in the dev server now, Vercel later), never in the browser. Advait chose to hold off on the key, so with no key the route returns a made-up response labeled "Sample · AI not connected".
- **2026-10-13: AI response shown as a card under the entry.** Advait picked this over a separate result screen. The entry is saved before the AI is asked, so a failed AI call never loses an entry; failures show a "Try again" button.
- **2026-10-13: Six features at once, as four tabs.** Advait asked for the weekly log, streak + nudge, quick tags, Ask your journal, weekly recap, and mood calendar, keeping the redesigned UI and adding animations. Claude put them on a bottom tab bar (Today, Week, Calendar, Ask) with hash links (#week etc.) instead of separate HTML pages, so the app stays one small bundle. Animations respect the phone's Reduce Motion setting.
- **2026-10-13: Reminders through the phone's calendar.** iPhone web apps can't send daily notifications without a push server, so "Add to calendar" downloads a repeating calendar event, and an in-app banner nudges after 6 PM if there's no entry yet. Real push notifications could come after hosting.
- **2026-10-13: Weekly recap computed on the phone, not by AI.** Average, best day, top tag, and a tag pattern ("Days tagged Gym averaged 8.0, vs 5.0") are simple math, so they work without a key and cost nothing.
- **2026-10-13: Redesign, dark only.** Advait found the first design ugly and liked the dark scheme with the periwinkle accent. Claude made it dark-only (even when the phone is in light mode), with Fraunces/Inter fonts, a glowing record button, and ratings colored green/amber/red.

## Problems

- **2026-10-13: App stopped loading mid-change.** While improvements were half-built, `tags.ts` no longer exported `TAGS` but the Today screen still imported it, so the page failed to load in the running dev server. Advait asked to go back; the work was stashed (main restored) and later saved on the `wip-improvements` branch. Lesson: bring changes in one at a time and keep the app loading between steps.
