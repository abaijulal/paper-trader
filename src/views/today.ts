import { fetchReflection } from "../api";
import { celebrate, MILESTONE_MESSAGES } from "../celebrate";
import {
  currentStreak,
  dayKey,
  longestStreak,
  reachedMilestone,
} from "../days";
import {
  addEntry,
  createBackup,
  importEntries,
  loadEntries,
  parseBackup,
  saveReflection,
  type JournalEntry,
} from "../entries";
import { entryCard } from "../entryCard";
import {
  addCustomTag,
  allTags,
  loadCustomTags,
  removeCustomTag,
  TAG_IDEAS,
  tagName,
} from "../tags";
import type { Reflection } from "../reflection";
import { dailyReminderCalendar } from "../reminder";
import {
  isDictationSupported,
  startDictation,
  type Dictation,
} from "../speech";
import {
  countUp,
  create,
  element,
  formatDateTime,
  ratingClass,
  staggerIn,
  tagChips,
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
const tagManager = element<HTMLDivElement>("tag-manager");
const newTagEmoji = element<HTMLInputElement>("new-tag-emoji");
const newTagLabel = element<HTMLInputElement>("new-tag-label");
const newTagAdd = element<HTMLButtonElement>("new-tag-add");
const newTagError = element<HTMLParagraphElement>("new-tag-error");
const tagIdeasHeading = element<HTMLParagraphElement>("tag-ideas-heading");
const tagIdeas = element<HTMLDivElement>("tag-ideas");
const customTagsHeading = element<HTMLParagraphElement>("custom-tags-heading");
const customTagList = element<HTMLUListElement>("custom-tag-list");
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
  const addChip = create(
    "button",
    "tag-chip add-tag-chip",
    tagManager.hidden ? "＋ Add tag" : "Done",
  );
  addChip.type = "button";
  addChip.setAttribute("aria-expanded", String(!tagManager.hidden));
  addChip.setAttribute("aria-controls", "tag-manager");
  addChip.addEventListener("click", () => {
    tagManager.hidden = !tagManager.hidden;
    renderTagPicker();
    if (!tagManager.hidden) {
      renderTagManager();
      newTagLabel.focus();
    }
  });
  tagPicker.replaceChildren(...tagChips(selectedTags), addChip);
}

function addTag(emoji: string, label: string): void {
  try {
    const tag = addCustomTag(localStorage, emoji, label);
    selectedTags.add(tag.id);
  } catch (error) {
    newTagError.textContent = (error as Error).message;
    newTagError.hidden = false;
    return;
  }
  newTagError.hidden = true;
  newTagEmoji.value = "";
  newTagLabel.value = "";
  renderTagPicker();
  renderTagManager();
}

function renderTagManager(): void {
  const takenLabels = new Set(allTags().map((tag) => tag.label.toLowerCase()));
  const ideas = TAG_IDEAS.filter(
    (idea) => !takenLabels.has(idea.label.toLowerCase()),
  ).map((idea) => {
    const chip = create("button", "tag-chip", `＋ ${idea.emoji} ${idea.label}`);
    chip.type = "button";
    chip.addEventListener("click", () => addTag(idea.emoji, idea.label));
    return chip;
  });
  tagIdeasHeading.hidden = ideas.length === 0;
  tagIdeas.replaceChildren(...ideas);

  const custom = loadCustomTags(localStorage);
  customTagsHeading.hidden = custom.length === 0;
  customTagList.replaceChildren(
    ...custom.map((tag) => {
      const item = create("li", "tag", tagName(tag));
      const remove = create("button", "remove-tag", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove the ${tag.label} tag`);
      remove.addEventListener("click", () => {
        try {
          removeCustomTag(localStorage, tag.id);
        } catch {
          return;
        }
        selectedTags.delete(tag.id);
        renderTagPicker();
        renderTagManager();
      });
      item.append(remove);
      return item;
    }),
  );
}

function renderRecentEntries(entries: JournalEntry[]): void {
  emptyHistory.hidden = entries.length > 0;
  const items = entries.slice(0, RECENT_ENTRY_COUNT).map((entry) => {
    const item = create("li", "entry");
    item.append(
      entryCard(entry, { showDate: true, onChange: refreshAfterEntryChange }),
    );
    return item;
  });
  staggerIn(items);
  entryList.replaceChildren(...items);
}

function streakLabel(days: number, best: number): string {
  if (best > days) {
    return `${days}-day streak · best ${best}`;
  }
  return days >= 3 ? `${days}-day streak · your best!` : `${days}-day streak`;
}

/**
 * Updates the streak pill and evening nudge. `justSaved` is true right after
 * saving an entry, the only time a milestone is celebrated (not on every open).
 */
function renderStreakAndNudge(
  entries: JournalEntry[],
  justSaved = false,
): void {
  const days = currentStreak(entries);
  streak.hidden = days === 0;
  streakText.textContent = streakLabel(days, longestStreak(entries));
  if (days > shownStreak && shownStreak > 0) {
    streak.classList.remove("bump");
    void streak.offsetWidth;
    streak.classList.add("bump");
  }
  const milestone = justSaved ? reachedMilestone(shownStreak, days) : null;
  if (milestone !== null) {
    celebrate(MILESTONE_MESSAGES[milestone]);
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
function showTodaysReflection(entries: JournalEntry[]): boolean {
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
    return true;
  }
  return false;
}

/** After an entry is edited or deleted, redraw so the response card never shows stale text. */
function refreshAfterEntryChange(): void {
  showToday();
  if (!showTodaysReflection(loadEntries(localStorage))) {
    reflectionSection.hidden = true;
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
  renderStreakAndNudge(entries, true);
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
  newTagAdd.addEventListener("click", () =>
    addTag(newTagEmoji.value, newTagLabel.value),
  );
  newTagLabel.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      addTag(newTagEmoji.value, newTagLabel.value);
    }
  });
  exportButton.addEventListener("click", exportBackup);
  importButton.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0];
    if (file !== undefined) {
      void importBackup(file);
    }
  });

  renderTagPicker();
  // Browsers can restore typed text after a reload, so match Save to what's there.
  updateSaveButton();
  showTodaysReflection(loadEntries(localStorage));
}

/** Redraws the parts of Today that depend on saved entries. */
export function showToday(): void {
  const entries = loadEntries(localStorage);
  renderRecentEntries(entries);
  renderStreakAndNudge(entries);
}
