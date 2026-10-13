/** Small DOM helpers shared by every screen. */

import type { JournalEntry } from "./entries";
import { findTag, tagName } from "./tags";

export function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`Missing element #${id}`);
  }
  return found as T;
}

export function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  if (className !== undefined) {
    created.className = className;
  }
  if (text !== undefined) {
    created.textContent = text;
  }
  return created;
}

/** Color class for a rating: green for good days, amber for okay, red for rough. */
export function ratingClass(rating: number): string {
  if (rating >= 7) {
    return "rating-high";
  }
  return rating >= 4 ? "rating-mid" : "rating-low";
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Counts a number up from zero, so ratings feel like they're being worked out. */
export function countUp(
  target: HTMLElement,
  value: number,
  decimals = 0,
): void {
  const finalText = value.toFixed(decimals);
  if (prefersReducedMotion()) {
    target.textContent = finalText;
    return;
  }
  target.textContent = (0).toFixed(decimals);
  const durationMs = 700;
  const startTime = performance.now();
  const step = (now: number) => {
    const progress = Math.min(1, (now - startTime) / durationMs);
    const eased = 1 - (1 - progress) ** 3;
    target.textContent = (value * eased).toFixed(decimals);
    if (progress < 1) {
      requestAnimationFrame(step);
    } else {
      target.textContent = finalText;
    }
  };
  requestAnimationFrame(step);
}

/** Gives list items an index so CSS can stagger their entrance animation. */
export function staggerIn(items: HTMLElement[]): void {
  items.forEach((item, index) => {
    item.style.setProperty("--stagger", String(Math.min(index, 12)));
  });
}

export function formatTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateTime(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ratingChip(rating: number): HTMLSpanElement {
  return create("span", `rating-chip ${ratingClass(rating)}`, `${rating}/10`);
}

export function tagList(tagIds: string[] | undefined): HTMLUListElement | null {
  const tags = (tagIds ?? []).flatMap((id) => {
    const tag = findTag(id);
    return tag === undefined ? [] : [tag];
  });
  if (tags.length === 0) {
    return null;
  }
  const list = create("ul", "tag-list");
  list.setAttribute("aria-label", "Tags");
  list.append(...tags.map((tag) => create("li", "tag", tagName(tag))));
  return list;
}

/** A full entry: time, rating, tags, the AI's summary and reply, and what was said. */
export function entryDetail(entry: JournalEntry): HTMLElement {
  const article = create("article", "entry-detail");
  const header = create("div", "entry-detail-header");
  const time = create("time", "entry-time", formatTime(entry.createdAt));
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
  return article;
}
