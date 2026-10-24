import { fetchReflection } from "../api";
import { currentStreak, dayKey } from "../days";
import {
  addEntry,
  createBackup,
  importEntries,
  loadEntries,
  parseBackup,
  saveReflection,
  type JournalEntry,
} from "../entries";
import type { Reflection } from "../reflection";
import { dailyReminderCalendar } from "../reminder";
import {
  isDictationSupported,
  startDictation,
  type Dictation,
} from "../speech";
import { TAGS, tagName } from "../tags";
import {
  countUp,
  create,
  element,
  formatDateTime,
  ratingChip,
  ratingClass,
  staggerIn,
  tagList,
} from "../ui";

const RECENT_ENTRY_COUNT = 5;
/** After this hour, a missing entry for today gets a gentle nudge. */
const NUDGE_HOUR = 18;

const todayDate = element<HTMLParagraphElement>("today-date");
const streak = element<HTMLParagraphElement>("streak");
const streakText = element<HTMLSpanElement>("streak-text");
const nudge = element<HTMLDivElement>("nudge");
const nudgeText = element<HTMLParagraphElement>("nudge-text");
const recordButton = element<HTMLButtonElement>("record-button");
const recordLabel = element<HTMLSpanElement>("record-label");
const recorderHint = element<HTMLParagraphElement>("recorder-hint");
const recorderError = element<HTMLParagraphElement>("recorder-error");
const transcript = element<HTMLTextAreaElement>("transcript");
const interim = element<HTMLParagraphElement>("interim");
const tagPicker = element<HTMLDivElement>("tag-picker");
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
const reminderTime = element<HTMLInputElement>("reminder-time");
const reminderButton = element<HTMLButtonElement>("reminder-button");
const exportButton = element<HTMLButtonElement>("export-button");
const importButton = element<HTMLButtonElement>("import-button");
const importFile = element<HTMLInputElement>("import-file");
const backupStatus = element<HTMLParagraphElement>("backup-status");

let activeDictation: Dictation | null = null;
let statusTimer: number | undefined;
/** The entry the AI is responding to, kept so "Try again" knows what to resend. */
let reflectingOn: JournalEntry | null = null;
let shownStreak = 0;
const selectedTags = new Set<string>();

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
  saveStatus.classList.remove("pop");
  // Reading offsetWidth restarts the CSS animation when the class is re-added.
  void saveStatus.offsetWidth;
  saveStatus.classList.add("pop");
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    saveStatus.textContent = "";
  }, 4000);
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

function renderTagPicker(): void {
  tagPicker.replaceChildren(
    ...TAGS.map((tag) => {
      const chip = create("button", "tag-chip", tagName(tag));
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(selectedTags.has(tag.id)));
      chip.addEventListener("click", () => {
        if (selectedTags.has(tag.id)) {
          selectedTags.delete(tag.id);
        } else {
          selectedTags.add(tag.id);
        }
        chip.setAttribute("aria-pressed", String(selectedTags.has(tag.id)));
      });
      return chip;
    }),
  );
}

function renderRecentEntries(entries: JournalEntry[]): void {
  emptyHistory.hidden = entries.length > 0;
  const items = entries.slice(0, RECENT_ENTRY_COUNT).map((entry) => {
    const item = create("li", "entry");
    const header = create("div", "entry-detail-header");
    const date = create("time", "entry-time", formatDateTime(entry.createdAt));
    date.dateTime = entry.createdAt;
    header.append(date);
    if (entry.reflection !== undefined) {
      header.append(ratingChip(entry.reflection.rating));
    }
    item.append(header, create("p", "entry-text", entry.text));
    const tags = tagList(entry.tags);
    if (tags !== null) {
      item.append(tags);
    }
    return item;
  });
  staggerIn(items);
  entryList.replaceChildren(...items);
}

function renderStreakAndNudge(entries: JournalEntry[]): void {
  const days = currentStreak(entries);
  streak.hidden = days === 0;
  streakText.textContent = `${days}-day streak`;
  if (days > shownStreak && shownStreak > 0) {
    streak.classList.remove("bump");
    void streak.offsetWidth;
    streak.classList.add("bump");
  }
  shownStreak = days;

  const now = new Date();
  const journaledToday = entries.some(
    (entry) => dayKey(new Date(entry.createdAt)) === dayKey(now),
  );
  nudge.hidden = journaledToday || now.getHours() < NUDGE_HOUR;
  nudgeText.textContent =
    days > 0
      ? `You haven't journaled today. Record a minute to keep your ${days}-day streak going.`
      : "You haven't journaled today. It only takes a minute.";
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
    countUp(reflectionRating, state.reflection.rating);
    reflectionRatingBox.className = `rating ${ratingClass(state.reflection.rating)}`;
    reflectionSample.hidden = state.reflection.isSample !== true;
    reflectionDate.dateTime = state.entry.createdAt;
    reflectionDate.textContent = formatDateTime(state.entry.createdAt);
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
  renderRecentEntries(loadEntries(localStorage));
}

/** After reopening the app, show today's response again if there is one. */
function showTodaysReflection(entries: JournalEntry[]): void {
  const newest = entries[0];
  if (
    newest?.reflection !== undefined &&
    dayKey(new Date(newest.createdAt)) === dayKey(new Date())
  ) {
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
    entry = addEntry(localStorage, transcript.value, new Date(), [
      ...selectedTags,
    ]);
  } catch {
    showError(
      "Couldn't save this entry. Your browser may be blocking storage (private browsing?).",
    );
    return;
  }
  transcript.value = "";
  interim.textContent = "";
  selectedTags.clear();
  renderTagPicker();
  updateSaveButton();
  const entries = loadEntries(localStorage);
  renderRecentEntries(entries);
  renderStreakAndNudge(entries);
  showStatus("Saved ✓");
  void reflectOn(entry);
}

function downloadFile(contents: string, type: string, fileName: string): void {
  const link = create("a");
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
}

function downloadReminder(): void {
  downloadFile(
    dailyReminderCalendar(reminderTime.value, new Date()),
    "text/calendar",
    "journal-reminder.ics",
  );
  showStatus("Reminder file saved. Open it to add it to your calendar.");
}

function showBackupStatus(message: string, isError = false): void {
  backupStatus.textContent = message;
  backupStatus.classList.toggle("is-error", isError);
}

function countOf(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function exportBackup(): void {
  const entries = loadEntries(localStorage);
  if (entries.length === 0) {
    showBackupStatus("Nothing to back up yet. Save an entry first.", true);
    return;
  }
  downloadFile(
    createBackup(entries),
    "application/json",
    `journal-backup-${dayKey(new Date())}.json`,
  );
  showBackupStatus(`Exported ${countOf(entries.length, "entry", "entries")} ✓`);
}

async function importBackup(file: File): Promise<void> {
  try {
    const imported = parseBackup(await file.text());
    const { added, alreadyHere } = importEntries(localStorage, imported);
    const already =
      alreadyHere === 0 ? "" : ` (${alreadyHere} were already here)`;
    showBackupStatus(
      `Imported ${countOf(added, "new entry", "new entries")}${already} ✓`,
    );
    showToday();
  } catch (error) {
    showBackupStatus((error as Error).message, true);
  } finally {
    // Clear the picker so choosing the same file again still triggers an import.
    importFile.value = "";
  }
}

export function initToday(): void {
  todayDate.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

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
  reminderButton.addEventListener("click", downloadReminder);
  exportButton.addEventListener("click", exportBackup);
  importButton.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0];
    if (file !== undefined) {
      void importBackup(file);
    }
  });

  renderTagPicker();
  showTodaysReflection(loadEntries(localStorage));
}

/** Redraws the parts of Today that depend on saved entries. */
export function showToday(): void {
  const entries = loadEntries(localStorage);
  renderRecentEntries(entries);
  renderStreakAndNudge(entries);
}
