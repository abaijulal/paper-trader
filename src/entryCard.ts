import { fetchReflection } from "./api";
import {
  deleteEntry,
  type JournalEntry,
  saveReflection,
  updateEntry,
} from "./entries";
import {
  create,
  formatDateTime,
  formatTime,
  ratingChip,
  tagChips,
  tagList,
} from "./ui";

/** How long "Tap again to delete" waits for the second tap. */
const DELETE_CONFIRM_MS = 4000;

export interface EntryCardOptions {
  /** Show the full date, not just the time (for lists that span several days). */
  showDate?: boolean;
  /** Called after the entry is edited or deleted, so the screen can redraw. */
  onChange: () => void;
}

function smallButton(label: string, className = ""): HTMLButtonElement {
  const button = create("button", `link-button ${className}`.trim(), label);
  button.type = "button";
  return button;
}

/** Asks the AI again after an edit. If it fails, the old response stays. */
async function refreshReflection(
  entry: JournalEntry,
  onChange: () => void,
): Promise<void> {
  try {
    saveReflection(localStorage, entry.id, await fetchReflection(entry.text));
    onChange();
  } catch {
    // Keeping the previous response is better than showing an error on an old entry.
  }
}

function showEditor(
  article: HTMLElement,
  entry: JournalEntry,
  options: EntryCardOptions,
): void {
  const selected = new Set(entry.tags ?? []);
  const label = create("label", "field-label", "Edit entry");
  const textArea = create("textarea");
  textArea.id = `edit-${entry.id}`;
  label.htmlFor = textArea.id;
  textArea.rows = 4;
  textArea.value = entry.text;
  const chips = create("div", "tag-picker");
  chips.append(...tagChips(selected));
  const error = create("p", "error");
  error.hidden = true;
  const saveButton = create("button", "save-button", "Save changes");
  saveButton.type = "button";
  const cancelButton = smallButton("Cancel");
  const actions = create("div", "edit-actions");
  actions.append(saveButton, cancelButton);

  textArea.addEventListener("input", () => {
    saveButton.disabled = textArea.value.trim() === "";
  });
  cancelButton.addEventListener("click", () => {
    article.replaceWith(entryCard(entry, options));
  });
  saveButton.addEventListener("click", () => {
    let updated: JournalEntry;
    try {
      updated = updateEntry(localStorage, entry.id, textArea.value, [
        ...selected,
      ]);
    } catch {
      error.textContent = "Couldn't save the change. Try again.";
      error.hidden = false;
      return;
    }
    options.onChange();
    if (updated.text !== entry.text) {
      void refreshReflection(updated, options.onChange);
    }
  });

  article.classList.add("is-editing");
  article.replaceChildren(label, textArea, chips, error, actions);
  textArea.focus();
}

/** One entry: time, rating, tags, the AI's summary and reply, what was said, and Edit / Delete. */
export function entryCard(
  entry: JournalEntry,
  options: EntryCardOptions,
): HTMLElement {
  const article = create("article", "entry-detail");
  const header = create("div", "entry-detail-header");
  const time = create(
    "time",
    "entry-time",
    options.showDate === true
      ? formatDateTime(entry.createdAt)
      : formatTime(entry.createdAt),
  );
  time.dateTime = entry.createdAt;
  header.append(time);
  if (entry.reflection !== undefined) {
    header.append(ratingChip(entry.reflection.rating));
  }
  article.append(header);
  const tags = tagList(entry.tags);
  if (tags !== null) {
    article.append(tags);
  }
  if (entry.reflection !== undefined) {
    article.append(
      create("p", "entry-summary", entry.reflection.summary),
      create("blockquote", "entry-reply", entry.reflection.reply),
    );
  }
  article.append(create("p", "entry-text", entry.text));

  const editButton = smallButton("Edit");
  const deleteButton = smallButton("Delete", "is-danger");
  let confirmTimer: number | undefined;
  editButton.addEventListener("click", () =>
    showEditor(article, entry, options),
  );
  deleteButton.addEventListener("click", () => {
    if (confirmTimer === undefined) {
      deleteButton.textContent = "Tap again to delete";
      deleteButton.classList.add("is-confirming");
      confirmTimer = window.setTimeout(() => {
        confirmTimer = undefined;
        deleteButton.textContent = "Delete";
        deleteButton.classList.remove("is-confirming");
      }, DELETE_CONFIRM_MS);
      return;
    }
    window.clearTimeout(confirmTimer);
    try {
      deleteEntry(localStorage, entry.id);
    } catch {
      deleteButton.textContent = "Couldn't delete. Try again.";
      return;
    }
    options.onChange();
  });
  const actions = create("div", "entry-actions");
  actions.append(editButton, deleteButton);
  article.append(actions);
  return article;
}
