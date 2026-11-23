/**
 * One short note per stock ("waiting for a close over $350"), shown under the
 * name on Trade and as 📝 in the watchlist. Shared by every paper account,
 * like the watchlist.
 */
import type { KeyValueStorage } from "./portfolio";

const STORAGE_KEY = "paper-stock-notes-v1";
export const MAX_NOTE_LENGTH = 140;

export type StockNotes = Record<string, string>;

/** A note as saved: one line, trimmed, at most 140 characters. */
export function cleanNote(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE_LENGTH).trim();
}

export function loadNotes(
  storage: Pick<KeyValueStorage, "getItem">,
): StockNotes {
  try {
    const saved: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null || Array.isArray(saved)) {
      return {};
    }
    const notes: StockNotes = {};
    for (const [symbol, text] of Object.entries(saved)) {
      if (typeof text === "string" && cleanNote(text)) {
        notes[symbol] = cleanNote(text);
      }
    }
    return notes;
  } catch {
    return {};
  }
}

/** The notes with `symbol`'s set to `text`; an empty note removes it. */
export function withNote(
  notes: StockNotes,
  symbol: string,
  text: string,
): StockNotes {
  const { [symbol]: _old, ...rest } = notes;
  const note = cleanNote(text);
  return note ? { ...rest, [symbol]: note } : rest;
}

// ---------- The notes every page shares ----------

const listeners = new Set<() => void>();
let current: StockNotes | null = null;

function shared(): StockNotes {
  current ??= loadNotes(localStorage);
  return current;
}

export const stockNotes = {
  /** The note on `symbol`, or "" if there's none. */
  get(symbol: string): string {
    return shared()[symbol] ?? "";
  },
  set(symbol: string, text: string): void {
    current = withNote(shared(), symbol, text);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      // Without storage, notes last until the page closes.
    }
    listeners.forEach((listener) => listener());
  },
  /** Runs `listener` after any note changes, from any page. */
  onChange(listener: () => void): void {
    listeners.add(listener);
  },
};
