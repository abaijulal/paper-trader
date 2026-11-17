import { element, type Page, showToast } from "../dom";
import { playSound } from "../sounds";
import {
  activitySince,
  type Challenge,
  CHALLENGES,
  challengeCount,
  checkProgress,
  type Lesson,
  LESSONS,
  loadProgress,
  nextLesson,
  saveProgress,
} from "../lessons";
import { onStoreChange, store } from "../store";

const isLesson = (item: Lesson | Challenge): item is Lesson =>
  "paragraphs" in item;

/**
 * The Start here page: beginner lessons one at a time, each ending in a Try it
 * button, and challenges that fill in from real trades on any page.
 */
export function createLearnPage(openSymbol: (symbol: string) => void): Page {
  const progress = loadProgress(localStorage);
  let selected: Lesson = nextLesson(progress.done) ?? LESSONS[0];
  let visible = false;

  const list = element("lesson-list");
  const lessonProgress = element("lesson-progress");
  const title = element("lesson-title");
  const step = element("lesson-step");
  const body = element("lesson-body");
  const tryText = element("lesson-try-text");
  const checkLine = element("lesson-check");
  const tryButton = element<HTMLButtonElement>("lesson-try");
  const nextButton = element<HTMLButtonElement>("lesson-next");
  const challengeList = element("challenge-list");
  const challengeProgress = element("challenge-progress");

  const activity = () => activitySince(store.account, progress.since);

  function renderLessonList() {
    const done = progress.done;
    const count = LESSONS.filter((lesson) => done.has(lesson.id)).length;
    lessonProgress.textContent =
      count === LESSONS.length
        ? `All ${LESSONS.length} lessons done. Try the challenges next.`
        : `${count} of ${LESSONS.length} lessons done`;

    const upNext = nextLesson(done);
    list.replaceChildren(
      ...LESSONS.map((lesson, index) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "lesson-link";
        if (lesson === selected) button.setAttribute("aria-current", "step");
        const mark = document.createElement("span");
        mark.className = done.has(lesson.id)
          ? "lesson-mark done"
          : "lesson-mark";
        mark.textContent = done.has(lesson.id) ? "✓" : String(index + 1);
        mark.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.textContent = lesson.title;
        button.append(mark, name);
        if (lesson === upNext) {
          const tag = document.createElement("span");
          tag.className = "lesson-next-tag";
          tag.textContent = "Next";
          button.append(tag);
        }
        button.setAttribute(
          "aria-label",
          `${lesson.title}${done.has(lesson.id) ? ", done" : ""}`,
        );
        button.addEventListener("click", () => {
          selected = lesson;
          render();
        });
        item.append(button);
        return item;
      }),
    );
  }

  function renderLesson() {
    const index = LESSONS.indexOf(selected);
    step.textContent = `Lesson ${index + 1} of ${LESSONS.length}`;
    title.textContent = selected.title;
    body.replaceChildren(
      ...selected.paragraphs.map((text) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        return paragraph;
      }),
    );
    tryText.textContent = selected.tryIt;
    const done = progress.done.has(selected.id);
    checkLine.hidden = !selected.check;
    checkLine.classList.toggle("done", done);
    checkLine.textContent = done
      ? "✓ Done: you did this in your paper account."
      : (selected.check?.hint ?? "");
    tryButton.textContent = done ? "Try it again" : "Try it";
    nextButton.hidden = index === LESSONS.length - 1;
  }

  function renderChallenges() {
    const now = activity();
    const finished = CHALLENGES.filter((c) => progress.done.has(c.id)).length;
    challengeProgress.textContent = `${finished} of ${CHALLENGES.length} done`;
    challengeList.replaceChildren(
      ...CHALLENGES.map((challenge) => {
        const done = progress.done.has(challenge.id);
        // Finished challenges stay full even if the account was reset since.
        const count = done ? challenge.goal : challengeCount(challenge, now);
        const item = document.createElement("li");
        item.className = done ? "challenge done" : "challenge";
        const mark = document.createElement("span");
        mark.className = done ? "lesson-mark done" : "lesson-mark";
        mark.textContent = done ? "✓" : "";
        mark.setAttribute("aria-hidden", "true");
        const text = document.createElement("div");
        text.className = "challenge-text";
        const name = document.createElement("strong");
        name.textContent = challenge.title;
        const why = document.createElement("span");
        why.className = "muted";
        why.textContent = challenge.why;
        const bar = document.createElement("div");
        bar.className = "challenge-bar";
        bar.setAttribute("role", "progressbar");
        bar.setAttribute("aria-label", challenge.title);
        bar.setAttribute("aria-valuemin", "0");
        bar.setAttribute("aria-valuemax", String(challenge.goal));
        bar.setAttribute("aria-valuenow", String(count));
        const fill = document.createElement("span");
        fill.style.width = `${(count / challenge.goal) * 100}%`;
        bar.append(fill);
        text.append(name, why, bar);
        const tally = document.createElement("span");
        tally.className = "challenge-count";
        tally.textContent = `${count} of ${challenge.goal}`;
        item.append(mark, text, tally);
        return item;
      }),
    );
  }

  function render() {
    renderLessonList();
    renderLesson();
    renderChallenges();
  }

  /** Checks the account for newly finished lessons and challenges. */
  function sync(announce: boolean) {
    const finished = checkProgress(progress, activity());
    if (finished.length === 0) return;
    saveProgress(localStorage, progress);
    if (progress.done.has(selected.id)) {
      selected = nextLesson(progress.done) ?? selected;
    }
    if (announce) {
      for (const item of finished) {
        const kind = isLesson(item) ? "Lesson" : "Challenge";
        showToast(`✓ ${kind} done: ${item.title}`, "up", "celebrate");
        playSound("badge");
      }
    }
  }

  // Trades made before this page existed count, but quietly.
  sync(false);
  let lastTrades = store.account.trades;
  let lastOrders = store.account.orders;
  onStoreChange(() => {
    // Prices change every few seconds; only trades and orders matter here.
    const { trades, orders } = store.account;
    if (trades === lastTrades && orders === lastOrders) return;
    lastTrades = trades;
    lastOrders = orders;
    sync(true);
    if (visible) render();
  });

  tryButton.addEventListener("click", () => {
    const lesson = selected;
    // Reading lessons finish here; trading lessons finish when you trade.
    if (!lesson.check) {
      progress.done.add(lesson.id);
      saveProgress(localStorage, progress);
      selected = nextLesson(progress.done) ?? selected;
      render();
    }
    if (lesson.practice.page === "trade") {
      openSymbol(lesson.practice.symbol);
    } else {
      location.hash = "#home";
    }
  });

  nextButton.addEventListener("click", () => {
    selected = LESSONS[LESSONS.indexOf(selected) + 1] ?? selected;
    render();
  });

  element("lesson-reset").addEventListener("click", () => {
    progress.done.clear();
    progress.since = Date.now();
    saveProgress(localStorage, progress);
    selected = LESSONS[0];
    render();
  });

  render();
  return {
    show() {
      visible = true;
      render();
    },
    hide() {
      visible = false;
    },
  };
}
