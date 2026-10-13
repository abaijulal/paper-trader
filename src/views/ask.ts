import { askJournal } from "../api";
import { loadEntries } from "../entries";
import { toQuestionEntries } from "../journalQuestion";
import { element } from "../ui";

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

async function ask(): Promise<void> {
  const entries = toQuestionEntries(loadEntries(localStorage));
  isAsking = true;
  updateAskButton();
  showAnswerState("loading");
  try {
    const result = await askJournal(question.value.trim(), entries);
    answerSample.hidden = result.isSample !== true;
    showAnswerState("answer", result.answer);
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
    ? `Answers come from your ${count} ${count === 1 ? "entry" : "entries"}.`
    : "Write a few entries first, then ask about them here.";
  updateAskButton();
}

export function initAsk(): void {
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
