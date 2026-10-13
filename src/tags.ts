export interface Tag {
  id: string;
  emoji: string;
  label: string;
}

/** One-tap tags for an entry. They give pattern finding clean data even when an entry is short. */
export const TAGS: readonly Tag[] = [
  { id: "slept-well", emoji: "😴", label: "Slept well" },
  { id: "gym", emoji: "🏋️", label: "Gym" },
  { id: "productive", emoji: "📚", label: "Productive" },
  { id: "ate-well", emoji: "🥗", label: "Ate well" },
  { id: "social", emoji: "👥", label: "Social" },
  { id: "stressed", emoji: "😩", label: "Stressed" },
];

export function findTag(id: string): Tag | undefined {
  return TAGS.find((tag) => tag.id === id);
}

export function tagName(tag: Tag): string {
  return `${tag.emoji} ${tag.label}`;
}
