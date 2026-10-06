import "./style.css";
import { addEntry, loadEntries, type JournalEntry } from "./entries";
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

let activeDictation: Dictation | null = null;
let statusTimer: number | undefined;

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
      item.append(date, text);
      return item;
    }),
  );
}

function saveCurrentEntry(): void {
  stopRecording();
  try {
    addEntry(localStorage, transcript.value);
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

renderEntries(loadEntries(localStorage));
