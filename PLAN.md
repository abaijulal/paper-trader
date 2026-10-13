# Project Plan

<!-- Claude keeps this file current; see "Keeping PLAN.md" in CLAUDE.md. -->

## The App

A voice journal. At the end of the day you talk for about a minute about how it went, and AI gives back a quick summary, a rating for the day, and a short response. Over weeks, it looks across entries for patterns (sleep, gym, food, mood, productivity) you would not spot yourself.

It is for Advait first: their days are cafe, gym, calorie tracking, homework, extracurriculars, internship applications, music, and bus rides, and they wanted something useful in daily life with AI doing real work. Any student could use it the same way.

## Done

- 2026-10-06: First screen built: record button with live speech-to-text (browser built-in), editable entry box, Save, and a "Past entries" list stored on the device. Typing and saving checked in the browser (survives reload); 4 tests pass. Voice recording not yet tried by Advait.

## Next

1. AI response for each entry: short summary, a rating for the day, and a reply. Needs a small server function so the AI key is never in the app.
2. Weekly log on its own page: the week's entries day by day, so you can look back over how the week went.
3. Try voice recording on the Mac (Chrome or Safari, http://localhost:5173) and fix anything that is off.
4. Pick a name for the app ("Voice Journal" is a placeholder).
5. Host it on a free service (likely Vercel) so it opens from a link on an iPhone and can be added to the home screen. Needs a newer Node than the installed 16.
6. Pull structured details out of each entry (sleep, gym, food, mood, productivity).
7. Pattern finding across a week or more of entries.

## Decisions

- **2026-10-06: Idea.** Brainstormed many ideas (bus-aware planner, camera rep counter, music tools, scam checker, AI party game, screenshot-to-calendar "second brain", and others). Advait turned down the planner-style ideas as too common, the serious ones (scams, leases) as boring, games as not useful enough, and screenshot capture as too small. They picked the voice journal that finds patterns because it is useful in daily life and the AI does real work. Saved as a backup: a hands-free gym logger that counts reps with the phone's motion sensor, with an optional "beat mode".
- **2026-10-06: Web app, not native iOS.** Advait has an iPhone and a Mac, but Xcode is not installed and macOS 14.3 is too old for current Xcode. A web app runs in iPhone Safari (Add to Home Screen) and classmates can open it from a link. Cost: no automatic Apple Health data (sleep, steps), so for now those come from what you say in the entry. May revisit native later.
- **2026-10-06: Vite + plain TypeScript.** Small, mainstream, and works on the installed Node 16. No UI framework yet; the app is a couple of screens.
- **2026-10-06: Entries stay on the device first.** Journal entries are personal, so they are stored in the browser on the phone, not on a server, until there is a reason to sync.
- **2026-10-06: Collaboration style: Guided, for now.**
- **2026-10-13: Collaboration style: Conversational.** The CS 124 starter dropped Guided; Advait chose Conversational (Claude codes, Advait steers and reviews).
- **2026-10-13: AI response and weekly log come next.** Advait put these ahead of trying voice and naming the app.

## Problems
