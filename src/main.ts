import "./style.css";
import {
  addEntry,
  loadEntries,
  saveReflection,
  type JournalEntry,
} from "./entries";
import type { Reflection } from "./reflection";
import { fetchReflection } from "./reflectionApi";
import { isDictationSupported, startDictation, type Dictation } from "./speech";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`Missing element #${id}`);
  }
  return found as T;
}

const todayDate = element<HTMLParagraphElement>("today-date");
const recordButton = element<HTMLButtonElement>("record-button");
const recordLabel = element<HTMLSpanElement>("record-label");
const recorderHint = element<HTMLParagraphElement>("recorder-hint");
const recorderError = element<HTMLParagraphElement>("recorder-error");
const transcript = element<HTMLTextAreaElement>("transcript");
const interim = element<HTMLParagraphElement>("interim");
const saveButton = element<HTMLButtonElement>("save-button");
const saveStatus = element<HTMLParagraphElement>("save-status");
const emptyHistory = element<HTMLParagraphElement>("empty-history");
const entryList = element<HTMLUListElement>("entry-list");
const reflectionSection = element<HTMLElement>("reflection");
const reflectionLoading = element<HTMLParagraphElement>("reflection-loading");
const reflectionFailed = element<HTMLDivElement>("reflection-failed");
const reflectionError = element<HTMLParagraphElement>("reflection-error");
const reflectionRetry = element<HTMLButtonElement>("reflection-retry");
const reflectionCard = element<HTMLElement>("reflection-card");
const reflectionRating = element<HTMLSpanElement>("reflection-rating");
const reflectionRatingBox = element<HTMLParagraphElement>(
  "reflection-rating-box",
);
const reflectionSample = element<HTMLParagraphElement>("reflection-sample");
const reflectionDate = element<HTMLTimeElement>("reflection-date");
const reflectionSummary = element<HTMLParagraphElement>("reflection-summary");
const reflectionReply = element<HTMLQuoteElement>("reflection-reply");

let activeDictation: Dictation | null = null;
let statusTimer: number | undefined;
/** The entry the AI is responding to, kept so "Try again" knows what to resend. */
let reflectingOn: JournalEntry | null = null;

todayDate.textContent = new Date().toLocaleDateString(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

function showError(message: string): void {
  recorderError.textContent = message;
  recorderError.hidden = false;
}

function clearError(): void {
  recorderError.hidden = true;
  recorderError.textContent = "";
}

function showStatus(message: string): void {
  saveStatus.textContent = message;
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    saveStatus.textContent = "";
  }, 3000);
}

function updateSaveButton(): void {
  saveButton.disabled = transcript.value.trim() === "";
}

function setRecording(isRecording: boolean): void {
  recordButton.classList.toggle("is-recording", isRecording);
  recordButton.setAttribute("aria-pressed", String(isRecording));
  recordLabel.textContent = isRecording
    ? "Listening… tap to stop"
    : "Tap to record";
}

function startRecording(): void {
  clearError();
  // Keep anything already in the box so a second recording adds to it.
  const existingText = transcript.value.trim();
  const prefix = existingText === "" ? "" : `${existingText} `;
  try {
    activeDictation = startDictation({
      onTranscript(finalText, interimText) {
        transcript.value = prefix + finalText.trim();
        interim.textContent = interimText;
        updateSaveButton();
      },
      onError: showError,
      onStop() {
        activeDictation = null;
        interim.textContent = "";
        setRecording(false);
      },
    });
    setRecording(true);
  } catch {
    showError("Couldn't start recording. You can type your entry instead.");
  }
}

function stopRecording(): void {
  activeDictation?.stop();
}

/** Picks the color class for a rating: green for good days, amber for okay, red for rough. */
function ratingClass(rating: number): string {
  if (rating >= 7) {
    return "rating-high";
  }
  return rating >= 4 ? "rating-mid" : "rating-low";
}

function formatEntryDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function renderEntries(entries: JournalEntry[]): void {
  emptyHistory.hidden = entries.length > 0;
  entryList.replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement("li");
      item.className = "entry";
      const date = document.createElement("time");
      date.dateTime = entry.createdAt;
      date.textContent = formatEntryDate(entry.createdAt);
      const text = document.createElement("p");
      text.textContent = entry.text;
      if (entry.reflection !== undefined) {
        const rating = document.createElement("span");
        rating.className = `entry-rating ${ratingClass(entry.reflection.rating)}`;
        rating.textContent = `${entry.reflection.rating}/10`;
        item.append(rating);
      }
      item.append(date, text);
      return item;
    }),
  );
}

type ReflectionState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; entry: JournalEntry; reflection: Reflection };

function showReflection(state: ReflectionState): void {
  reflectionSection.hidden = false;
  reflectionLoading.hidden = state.kind !== "loading";
  reflectionFailed.hidden = state.kind !== "failed";
  reflectionCard.hidden = state.kind !== "ready";
  if (state.kind === "failed") {
    reflectionError.textContent = state.message;
  }
  if (state.kind === "ready") {
    reflectionRating.textContent = String(state.reflection.rating);
    reflectionRatingBox.className = `rating ${ratingClass(state.reflection.rating)}`;
    reflectionSample.hidden = state.reflection.isSample !== true;
    reflectionDate.dateTime = state.entry.createdAt;
    reflectionDate.textContent = formatEntryDate(state.entry.createdAt);
    reflectionSummary.textContent = state.reflection.summary;
    reflectionReply.textContent = state.reflection.reply;
  }
}

async function reflectOn(entry: JournalEntry): Promise<void> {
  reflectingOn = entry;
  showReflection({ kind: "loading" });
  let reflection: Reflection;
  try {
    reflection = await fetchReflection(entry.text);
  } catch (error) {
    showReflection({ kind: "failed", message: (error as Error).message });
    return;
  }
  try {
    saveReflection(localStorage, entry.id, reflection);
  } catch {
    // The response is still worth showing even if it couldn't be stored.
  }
  showReflection({ kind: "ready", entry, reflection });
  renderEntries(loadEntries(localStorage));
}

function isToday(isoDate: string): boolean {
  return new Date(isoDate).toDateString() === new Date().toDateString();
}

/** After reopening the app, show today's response again if there is one. */
function showTodaysReflection(entries: JournalEntry[]): void {
  const newest = entries[0];
  if (newest?.reflection !== undefined && isToday(newest.createdAt)) {
    showReflection({
      kind: "ready",
      entry: newest,
      reflection: newest.reflection,
    });
  }
}

function saveCurrentEntry(): void {
  stopRecording();
  let entry: JournalEntry;
  try {
    entry = addEntry(localStorage, transcript.value);
  } catch {
    showError(
      "Couldn't save this entry. Your browser may be blocking storage (private browsing?).",
    );
    return;
  }
  transcript.value = "";
  interim.textContent = "";
  updateSaveButton();
  renderEntries(loadEntries(localStorage));
  showStatus("Saved ✓");
  void reflectOn(entry);
}

if (isDictationSupported()) {
  recordButton.addEventListener("click", () => {
    if (activeDictation === null) {
      startRecording();
    } else {
      stopRecording();
    }
  });
} else {
  recordButton.disabled = true;
  recordLabel.textContent = "Voice not supported here";
  recorderHint.textContent =
    "This browser can't turn speech into text. Type your entry below, or open the app in Safari or Chrome.";
}

transcript.addEventListener("input", updateSaveButton);
saveButton.addEventListener("click", saveCurrentEntry);
reflectionRetry.addEventListener("click", () => {
  if (reflectingOn !== null) {
    void reflectOn(reflectingOn);
  }
});

const savedEntries = loadEntries(localStorage);
renderEntries(savedEntries);
showTodaysReflection(savedEntries);
