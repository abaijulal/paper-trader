export interface Tag {
  id: string;
  emoji: string;
  label: string;
}

/** Built-in one-tap tags. They give pattern finding clean data even when an entry is short. */
export const DEFAULT_TAGS: readonly Tag[] = [
  { id: "slept-well", emoji: "😴", label: "Slept well" },
  { id: "gym", emoji: "🏋️", label: "Gym" },
  { id: "productive", emoji: "📚", label: "Productive" },
  { id: "ate-well", emoji: "🥗", label: "Ate well" },
  { id: "social", emoji: "👥", label: "Social" },
  { id: "stressed", emoji: "😩", label: "Stressed" },
];

/** Ready-made ideas for custom tags, picked to fit Advait's days. */
export const TAG_IDEAS: readonly Omit<Tag, "id">[] = [
  { emoji: "☕", label: "Cafe" },
  { emoji: "🎵", label: "Music" },
  { emoji: "🚌", label: "Commute" },
  { emoji: "📝", label: "Applied" },
];

export const MAX_TAG_LABEL_LENGTH = 20;
const CUSTOM_TAGS_KEY = "voice-journal.custom-tags";

function isTag(value: unknown): value is Tag {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { id, emoji, label } = value as Record<string, unknown>;
  return (
    typeof id === "string" &&
    typeof emoji === "string" &&
    typeof label === "string"
  );
}

export function loadCustomTags(storage: Storage): Tag[] {
  try {
    const parsed: unknown = JSON.parse(
      storage.getItem(CUSTOM_TAGS_KEY) ?? "[]",
    );
    return Array.isArray(parsed) ? parsed.filter(isTag) : [];
  } catch {
    return [];
  }
}

/** The browser's storage, or null where there is none (such as in tests). */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The tags you made, or none where there is no browser storage. */
export function loadCustomTagsSafely(): Tag[] {
  const storage = browserStorage();
  return storage === null ? [] : loadCustomTags(storage);
}

/** Built-in tags followed by the ones you made. */
export function allTags(): Tag[] {
  return [...DEFAULT_TAGS, ...loadCustomTagsSafely()];
}

/**
 * Adds a tag of your own. Throws with a readable message if the name is
 * blank, too long, or already taken, or if storage refuses the write.
 */
export function addCustomTag(
  storage: Storage,
  emoji: string,
  label: string,
): Tag {
  const trimmedLabel = label.trim();
  if (trimmedLabel === "") {
    throw new Error("Give the tag a name.");
  }
  if (trimmedLabel.length > MAX_TAG_LABEL_LENGTH) {
    throw new Error(
      `Keep tag names under ${MAX_TAG_LABEL_LENGTH + 1} characters.`,
    );
  }
  const custom = loadCustomTags(storage);
  const taken = [...DEFAULT_TAGS, ...custom].some(
    (tag) => tag.label.toLowerCase() === trimmedLabel.toLowerCase(),
  );
  if (taken) {
    throw new Error(`You already have a "${trimmedLabel}" tag.`);
  }
  const tag: Tag = {
    id: `custom-${Date.now().toString(36)}`,
    // Keep only the first symbol so a pasted string doesn't become the "emoji".
    emoji: [...emoji.trim()].slice(0, 2).join("") || "🏷️",
    label: trimmedLabel,
  };
  storage.setItem(CUSTOM_TAGS_KEY, JSON.stringify([...custom, tag]));
  return tag;
}

/** Removes a custom tag. Entries that used it keep the id; it just stops showing. */
export function removeCustomTag(storage: Storage, tagId: string): void {
  const remaining = loadCustomTags(storage).filter((tag) => tag.id !== tagId);
  storage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(remaining));
}

export function findTag(id: string): Tag | undefined {
  return allTags().find((tag) => tag.id === id);
}

export function tagName(tag: Tag): string {
  return `${tag.emoji} ${tag.label}`;
}
