import { element, type Page } from "../dom";
import {
  chapterPage,
  clampPage,
  CONTENTS_PAGE,
  COVER_PAGE,
  FIRST_CHAPTER_PAGE,
  GUIDE_CHAPTERS,
  PAGE_COUNT,
} from "../guideBook";

const PAGE_KEY = "paper-guide-page-v1";

function loadPage(): number {
  try {
    return clampPage(Number(localStorage.getItem(PAGE_KEY)));
  } catch {
    return COVER_PAGE;
  }
}

function savePage(page: number) {
  try {
    localStorage.setItem(PAGE_KEY, String(page));
  } catch {
    // Reopening at the cover is fine.
  }
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The Guide: every feature in the app as a booklet you page through. */
export function createGuidePage(): Page {
  const sheet = element("booklet-page");
  const prev = element<HTMLButtonElement>("booklet-prev");
  const next = element<HTMLButtonElement>("booklet-next");
  let page = loadPage();
  let visible = false;

  function jumpButton(label: string, target: number, className: string) {
    const button = make("button", className, label);
    button.type = "button";
    button.addEventListener("click", () => turnTo(target));
    return button;
  }

  function cover(): Node[] {
    const start = jumpButton(
      "Open the booklet →",
      CONTENTS_PAGE,
      "booklet-open",
    );
    return [
      make("p", "booklet-kicker", "The complete guide"),
      make("h1", "booklet-cover-title", "Paper Trader"),
      make(
        "p",
        "booklet-cover-text",
        "Everything the app does, chapter by chapter: charts, orders, options, analysis, practice games, and the trading terms behind them.",
      ),
      make(
        "p",
        "booklet-cover-meta",
        `${GUIDE_CHAPTERS.length} chapters · ${GUIDE_CHAPTERS.reduce((sum, chapter) => sum + chapter.features.length, 0)} features`,
      ),
      start,
    ];
  }

  function contents(): Node[] {
    const list = make("ol", "booklet-contents");
    GUIDE_CHAPTERS.forEach((chapter, index) => {
      const item = make("li", "");
      const button = jumpButton("", chapterPage(index), "booklet-contents-row");
      button.append(
        make("span", "booklet-contents-title", chapter.title),
        make("span", "booklet-contents-dots"),
        make("span", "booklet-contents-number", String(chapterPage(index) + 1)),
      );
      item.append(button);
      list.append(item);
    });
    return [make("h1", "booklet-heading", "Contents"), list];
  }

  function chapter(index: number): Node[] {
    const { title, page: route, intro, features } = GUIDE_CHAPTERS[index];
    const top = make("div", "booklet-chapter-top");
    top.append(
      make("p", "booklet-kicker", `Chapter ${index + 1}`),
      jumpButton("Contents", CONTENTS_PAGE, "booklet-link"),
    );
    const nodes: Node[] = [
      top,
      make("h1", "booklet-heading", title),
      make("p", "booklet-intro", intro),
    ];
    const list = make("dl", "booklet-features");
    for (const feature of features) {
      list.append(make("dt", "", feature.name), make("dd", "", feature.text));
    }
    nodes.push(list);
    if (route) {
      const go = make("a", "booklet-go", `Go to ${title.split(":")[0]} →`);
      go.href = `#${route}`;
      nodes.push(go);
    }
    return nodes;
  }

  function render() {
    sheet.classList.toggle("is-cover", page === COVER_PAGE);
    sheet.replaceChildren(
      ...(page === COVER_PAGE
        ? cover()
        : page === CONTENTS_PAGE
          ? contents()
          : chapter(page - FIRST_CHAPTER_PAGE)),
    );
    element("booklet-number").textContent = `Page ${page + 1} of ${PAGE_COUNT}`;
    prev.disabled = page === 0;
    next.disabled = page === PAGE_COUNT - 1;
  }

  function turnTo(target: number) {
    page = clampPage(target);
    savePage(page);
    render();
    sheet.scrollTop = 0;
    element("page-booklet").scrollTop = 0;
    sheet.focus({ preventScroll: true });
  }

  prev.addEventListener("click", () => turnTo(page - 1));
  next.addEventListener("click", () => turnTo(page + 1));
  document.addEventListener("keydown", (event) => {
    if (!visible || event.altKey || event.ctrlKey || event.metaKey) return;
    const { target } = event;
    if (target instanceof Element && target.closest("input, textarea, select"))
      return;
    if (event.key === "ArrowRight") turnTo(page + 1);
    else if (event.key === "ArrowLeft") turnTo(page - 1);
  });

  render();
  return {
    show() {
      visible = true;
    },
    hide() {
      visible = false;
    },
  };
}
