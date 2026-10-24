import { askJournal } from "../api";
import {
  clearAskHistory,
  loadAskHistory,
  saveToAskHistory,
} from "../askHistory";
import { loadEntries } from "../entries";
import { toQuestionEntries } from "../journalQuestion";
import { create, element, formatDateTime, staggerIn } from "../ui";

const form = element<HTMLFormElement>("ask-form");
const question = element<HTMLTextAreaElement>("ask-question");
const suggestions = element<HTMLDivElement>("ask-suggestions");
const askButton = element<HTMLButtonElement>("ask-button");
const note = element<HTMLParagraphElement>("ask-note");
const answer = element<HTMLElement>("answer");
const answerLoading = element<HTMLParagraphElement>("answer-loading");
const answerError = element<HTMLParagraphElement>("answer-error");
const answerBody = element<HTMLDivElement>("answer-body");
const answerSample = element<HTMLParagraphElement>("answer-sample");
const answerText = element<HTMLParagraphElement>("answer-text");
const history = element<HTMLElement>("ask-history");
const historyList = element<HTMLUListElement>("ask-history-list");
const historyClear = element<HTMLButtonElement>("ask-history-clear");

/** How long "Tap again to clear" waits for the second tap. */
const CLEAR_CONFIRM_MS = 4000;
let clearTimer: number | undefined;

let hasEntries = false;
let isAsking = false;

function updateAskButton(): void {
  askButton.disabled = !hasEntries || isAsking || question.value.trim() === "";
}

function showAnswerState(
  state: "loading" | "error" | "answer",
  text = "",
): void {
  answer.hidden = false;
  answerLoading.hidden = state !== "loading";
  answerError.hidden = state !== "error";
  answerBody.hidden = state !== "answer";
  if (state === "error") {
    answerError.textContent = text;
  }
  if (state === "answer") {
    answerText.textContent = text;
  }
}

function renderHistory(): void {
  const asked = loadAskHistory(localStorage);
  history.hidden = asked.length === 0;
  const items = asked.map((item) => {
    const row = create("li", "day-row");
    const details = create("details", "day-details");
    const summary = create("summary");
    const body = create("div", "day-summary-body");
    body.append(
      create("p", "history-question", item.question),
      create("p", "history-date", formatDateTime(item.askedAt)),
    );
    summary.append(body);
    const answerBlock = create("div", "day-entries");
    answerBlock.append(create("p", "answer-text", item.answer));
    if (item.isSample) {
      answerBlock.append(
        create("p", "sample-badge history-badge", "Sample · AI not connected"),
      );
    }
    details.append(summary, answerBlock);
    row.append(details);
    return row;
  });
  staggerIn(items);
  historyList.replaceChildren(...items);
}

function clearHistory(): void {
  if (clearTimer === undefined) {
    historyClear.textContent = "Tap again to clear";
    historyClear.classList.add("is-confirming");
    clearTimer = window.setTimeout(resetClearButton, CLEAR_CONFIRM_MS);
    return;
  }
  try {
    clearAskHistory(localStorage);
  } catch {
    return;
  }
  resetClearButton();
  renderHistory();
}

function resetClearButton(): void {
  window.clearTimeout(clearTimer);
  clearTimer = undefined;
  historyClear.textContent = "Clear";
  historyClear.classList.remove("is-confirming");
}

async function ask(): Promise<void> {
  const entries = toQuestionEntries(loadEntries(localStorage));
  isAsking = true;
  updateAskButton();
  showAnswerState("loading");
  try {
    const asked = question.value.trim();
    const result = await askJournal(asked, entries);
    answerSample.hidden = result.isSample !== true;
    showAnswerState("answer", result.answer);
    try {
      saveToAskHistory(localStorage, {
        question: asked,
        answer: result.answer,
        isSample: result.isSample === true,
        askedAt: new Date().toISOString(),
      });
    } catch {
      // The answer is still on screen; it just won't be in the history.
    }
    renderHistory();
  } catch (error) {
    showAnswerState("error", (error as Error).message);
  } finally {
    isAsking = false;
    updateAskButton();
  }
}

export function showAsk(): void {
  const count = loadEntries(localStorage).length;
  hasEntries = count > 0;
  note.textContent = hasEntries
    ? `Answers come from your ${count} ${count === 1 ? "entry" : "entries"}, which are sent to the AI to answer.`
    : "Write a few entries first, then ask about them here.";
  updateAskButton();
  renderHistory();
}

export function initAsk(): void {
  historyClear.addEventListener("click", clearHistory);
  question.addEventListener("input", updateAskButton);
  suggestions.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (button === null) {
      return;
    }
    question.value = button.textContent?.trim() ?? "";
    updateAskButton();
    question.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!askButton.disabled) {
      void ask();
    }
  });
}
