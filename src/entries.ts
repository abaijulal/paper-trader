import { parseReflection, type Reflection } from "./reflection";

export interface JournalEntry {
  id: string;
  createdAt: string;
  text: string;
  /** The AI's response; missing until it arrives (or if it failed). */
  reflection?: Reflection;
  /** Ids of quick tags from tags.ts, such as "gym". */
  tags?: string[];
}

const STORAGE_KEY = "voice-journal.entries";

function isJournalEntry(value: unknown): value is JournalEntry {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.text === "string" &&
    (candidate.reflection === undefined ||
      parseReflection(candidate.reflection) !== null) &&
    (candidate.tags === undefined ||
      (Array.isArray(candidate.tags) &&
        candidate.tags.every((tag) => typeof tag === "string")))
  );
}

/** Returns saved entries, newest first. Missing or corrupted data gives an empty list. */
export function loadEntries(storage: Storage): JournalEntry[] {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return [];
  }
  if (raw === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(isJournalEntry)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

/**
 * Saves a new entry and returns it. Throws if the text is blank or the
 * browser refuses to store it (for example, private browsing with storage full).
 */
export function addEntry(
  storage: Storage,
  text: string,
  now: Date = new Date(),
  tags: string[] = [],
): JournalEntry {
  const trimmedText = text.trim();
  if (trimmedText === "") {
    throw new Error("Entry is empty");
  }
  const entry: JournalEntry = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now.toISOString(),
    text: trimmedText,
  };
  if (tags.length > 0) {
    entry.tags = [...new Set(tags)];
  }
  const entries = [entry, ...loadEntries(storage)];
  storage.setItem(STORAGE_KEY, JSON.stringify(entries));
  return entry;
}

/** Attaches the AI's reflection to a saved entry. Throws if storage refuses the write. */
export function saveReflection(
  storage: Storage,
  entryId: string,
  reflection: Reflection,
): void {
  const entries = loadEntries(storage).map((entry) =>
    entry.id === entryId ? { ...entry, reflection } : entry,
  );
  storage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

const BACKUP_APP_NAME = "voice-journal";
const BACKUP_VERSION = 1;

/** A backup file's contents: every entry, plus enough labeling to recognize the file later. */
export function createBackup(
  entries: JournalEntry[],
  now: Date = new Date(),
): string {
  return JSON.stringify(
    {
      app: BACKUP_APP_NAME,
      version: BACKUP_VERSION,
      exportedAt: now.toISOString(),
      entries,
    },
    null,
    2,
  );
}

/** Reads entries out of a backup file. Throws with a readable message if it isn't one. */
export function parseBackup(fileText: string): JournalEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fileText);
  } catch {
    throw new Error("That file isn't a journal backup.");
  }
  const backup = parsed as Record<string, unknown> | null;
  if (
    typeof backup !== "object" ||
    backup === null ||
    backup.app !== BACKUP_APP_NAME ||
    !Array.isArray(backup.entries)
  ) {
    throw new Error("That file isn't a journal backup.");
  }
  if (typeof backup.version !== "number" || backup.version > BACKUP_VERSION) {
    throw new Error(
      "This backup is from a newer version of the app. Update the app first.",
    );
  }
  return backup.entries.filter(isJournalEntry);
}

/**
 * Adds backed-up entries to the journal. Entries already here are kept as
 * they are, so importing the same file twice changes nothing.
 */
export function importEntries(
  storage: Storage,
  imported: JournalEntry[],
): { added: number; alreadyHere: number } {
  const existing = loadEntries(storage);
  const existingIds = new Set(existing.map((entry) => entry.id));
  const newEntries = imported.filter((entry) => !existingIds.has(entry.id));
  storage.setItem(STORAGE_KEY, JSON.stringify([...existing, ...newEntries]));
  return {
    added: newEntries.length,
    alreadyHere: imported.length - newEntries.length,
  };
}

/**
 * Replaces an entry's text and tags, keeping when it was written. Throws if
 * the new text is blank, the entry doesn't exist, or storage refuses the write.
 */
export function updateEntry(
  storage: Storage,
  entryId: string,
  text: string,
  tags: string[],
): JournalEntry {
  const trimmedText = text.trim();
  if (trimmedText === "") {
    throw new Error("Entry is empty");
  }
  let updated: JournalEntry | null = null;
  const entries = loadEntries(storage).map((entry) => {
    if (entry.id !== entryId) {
      return entry;
    }
    const changed: JournalEntry = { ...entry, text: trimmedText };
    delete changed.tags;
    if (tags.length > 0) {
      changed.tags = [...new Set(tags)];
    }
    updated = changed;
    return changed;
  });
  if (updated === null) {
    throw new Error("Entry not found");
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(entries));
  return updated;
}

/** Removes an entry for good. Throws if storage refuses the write. */
export function deleteEntry(storage: Storage, entryId: string): void {
  const entries = loadEntries(storage).filter((entry) => entry.id !== entryId);
  storage.setItem(STORAGE_KEY, JSON.stringify(entries));
}
