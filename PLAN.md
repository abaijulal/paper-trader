# Project Plan

<!-- Claude keeps this file current; see "Keeping PLAN.md" in CLAUDE.md. -->

## The App

A voice journal. At the end of the day you talk for about a minute about how it went, and AI gives back a quick summary, a rating for the day, and a short response. Over weeks, it looks across entries for patterns (sleep, gym, food, mood, productivity) you would not spot yourself.

It is for Advait first: their days are cafe, gym, calorie tracking, homework, extracurriculars, internship applications, music, and bus rides, and they wanted something useful in daily life with AI doing real work. Any student could use it the same way.

## Done

- 2026-10-06: First screen built: record button with live speech-to-text (browser built-in), editable entry box, Save, and a "Past entries" list stored on the device. Typing and saving checked in the browser (survives reload); 4 tests pass. Voice recording not yet tried by Advait.
- 2026-10-13: AI response card (rating, summary, reply) after each save, through a `/api/reflect` server route. Sample responses until the Gemini key is added. Redesigned dark UI, which Advait said to keep. 11 tests pass.

- 2026-10-13: Week, Calendar, and Ask tabs; quick tags; streak with evening nudge; daily calendar reminder; animations. Sample answers until the key is added.
- 2026-10-23: Export / Import backup on the Today tab.
- 2026-10-24: Edit and delete any entry (AI response redone after an edit; delete needs a second tap).
- 2026-10-24: Custom tags with one-tap ideas (☕ Cafe, 🎵 Music, 🚌 Commute, 📝 Applied).
- 2026-10-24: Longest streak on the streak pill; confetti when a save reaches 7, 30, or 100 days.
- 2026-10-24: Bar chart of the week's ratings in the recap.
- 2026-10-24: Month summary under the calendar and swipe to change months.
- 2026-10-24: Past questions kept on the Ask tab, with a two-tap Clear.
- 2026-10-24: Pattern finding: a Patterns card on the Week tab compares days (sleep 7+ hours, gym, ate well, friends, productive, stressed, custom tags) over the last 60 days, e.g. "On days you worked out, you averaged 8.0, vs 4.8 otherwise."
- 2026-10-24: First-run welcome screen (shown once, only with no entries).
- 2026-10-24: App icon and web manifest, so Add to Home Screen gets an icon and opens full screen.
  (Everything from 2026-10-13 on was checked by Claude in the browser but not yet tried by Advait.)

## Next

Plan agreed 2026-10-23. One feature per step: build, check the app still loads, Advait tries it (about a minute), commit. Risky changes go on a branch first.

1. **Put it on the phone (in progress).** Host on Vercel, AI routes as Vercel functions (`api/`), real Gemini key. Done when: Advait opens a link on their iPhone, adds it to the Home Screen, records tonight's entry, and gets a real AI reply with no "Sample" label. Advait's part: install Node 22 LTS, get a Gemini key, make a free Vercel account.
2. ~~Export / Import backup~~ and ~~everything from the `wip-improvements` branch~~: done 2026-10-24 (see Done). The branch is kept for history but fully brought into main.
3. ~~Pattern finding~~: done 2026-10-24. Next for it: once the real AI is on, check its readings of sleep/gym/food on real entries, and consider "next day" patterns (sleep tonight → tomorrow's rating).
4. **Polish:** icon, first-run screen, and slow/offline states done 2026-10-24. Left: a real name for the app (Advait's choice; "Voice Journal" / "Journal" are placeholders in `index.html` and `public/manifest.webmanifest`).
5. **Advait tries everything built since 2026-10-13**, one quick check each (see the list in the last session).
6. Ideas for later: real push reminders once hosted; "next day" patterns; voice recording check on the iPhone.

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
- **2026-10-24: Patterns are counted on the phone; the AI only reads each entry.** Each entry's sleep/gym/food/social/productive/stress is read by the AI (stored with its response) or, until the key is in, by simple word matching; tags count too. The comparison itself is plain math, so it's free, works offline, and can't invent a pattern. A pattern needs 2+ rated days on each side and a gap of 1+ point. Alternative considered: asking the AI for patterns directly, rejected because it can make up connections from too few days.
- **2026-10-24: Honest privacy wording.** The welcome and backup text had implied entries never leave the device. They are stored only on the device, but each reply sends that entry to Google's Gemini, and Ask sends recent entries. Gemini's free tier may use what it's sent to improve Google's products, so the app now says where text goes instead of promising privacy. If Advait wants stronger privacy later, the paid Gemini tier doesn't use data that way.
- **2026-10-13: Redesign, dark only.** Advait found the first design ugly and liked the dark scheme with the periwinkle accent. Claude made it dark-only (even when the phone is in light mode), with Fraunces/Inter fonts, a glowing record button, and ratings colored green/amber/red.

## Problems

- **2026-10-13: App stopped loading mid-change.** While improvements were half-built, `tags.ts` no longer exported `TAGS` but the Today screen still imported it, so the page failed to load in the running dev server. Advait asked to go back; the work was stashed (main restored) and later saved on the `wip-improvements` branch. Lesson: bring changes in one at a time and keep the app loading between steps.
