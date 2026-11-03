import { element, type Page } from "../dom";
import {
  type Lesson,
  LESSONS,
  loadProgress,
  nextLesson,
  saveProgress,
} from "../lessons";

/**
 * The Start here page: a list of beginner lessons and one lesson at a time,
 * each ending in a Try it button that opens the page to practice on.
 */
export function createLearnPage(openSymbol: (symbol: string) => void): Page {
  const done = loadProgress(localStorage);
  let selected: Lesson = nextLesson(done) ?? LESSONS[0];

  const list = element("lesson-list");
  const progress = element("lesson-progress");
  const title = element("lesson-title");
  const step = element("lesson-step");
  const body = element("lesson-body");
  const tryText = element("lesson-try-text");
  const tryButton = element<HTMLButtonElement>("lesson-try");
  const nextButton = element<HTMLButtonElement>("lesson-next");

  function render() {
    const count = done.size;
    progress.textContent =
      count === LESSONS.length
        ? `All ${LESSONS.length} lessons done. You're ready to explore the rest of the app.`
        : `${count} of ${LESSONS.length} done`;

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
    tryButton.textContent = done.has(selected.id) ? "Try it again" : "Try it";
    nextButton.hidden = index === LESSONS.length - 1;
  }

  tryButton.addEventListener("click", () => {
    done.add(selected.id);
    saveProgress(localStorage, done);
    const practice = selected.practice;
    // Coming back shows the next lesson.
    selected = nextLesson(done) ?? selected;
    render();
    if (practice.page === "trade") {
      openSymbol(practice.symbol);
    } else {
      location.hash = "#home";
    }
  });

  nextButton.addEventListener("click", () => {
    selected = LESSONS[LESSONS.indexOf(selected) + 1] ?? selected;
    render();
  });

  element("lesson-reset").addEventListener("click", () => {
    done.clear();
    saveProgress(localStorage, done);
    selected = LESSONS[0];
    render();
  });

  render();
  return {
    show: render,
    hide() {
      // Nothing to stop: the page has no live prices.
    },
  };
}
