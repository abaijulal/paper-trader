import type { KeyValueStorage, Trade } from "./portfolio";

const STORAGE_KEY = "paper-sound-v1";

export type SoundName = "fill" | "win" | "loss" | "badge" | "alert";

/** One beep: its pitch in hertz, when it starts and how long it lasts (seconds), and how loud. */
interface Note {
  frequency: number;
  start: number;
  length: number;
  volume: number;
}

/** Short, quiet sounds: a click for a fill, rising notes for good news, one low note for a loss, two pings for an alert. */
export const SOUNDS: Record<SoundName, Note[]> = {
  fill: [{ frequency: 660, start: 0, length: 0.07, volume: 0.05 }],
  win: [
    { frequency: 660, start: 0, length: 0.1, volume: 0.06 },
    { frequency: 880, start: 0.1, length: 0.16, volume: 0.06 },
  ],
  loss: [{ frequency: 220, start: 0, length: 0.22, volume: 0.06 }],
  badge: [
    { frequency: 523, start: 0, length: 0.1, volume: 0.06 },
    { frequency: 659, start: 0.1, length: 0.1, volume: 0.06 },
    { frequency: 784, start: 0.2, length: 0.22, volume: 0.06 },
  ],
  // Two quick high pings, like a bell, for an alert going off.
  alert: [
    { frequency: 988, start: 0, length: 0.09, volume: 0.06 },
    { frequency: 988, start: 0.15, length: 0.12, volume: 0.06 },
  ],
};

/**
 * The sound for the newest of the trades added since `before`, or null when
 * nothing new filled. A close plays win or loss; anything else a plain click.
 */
export function soundForTrades(
  before: Trade[],
  after: Trade[],
): SoundName | null {
  // Trades are kept newest first, and a reset swaps in a shorter list.
  if (after.length <= before.length || after[0] === before[0]) return null;
  const pnl = after[0].realizedPnl;
  if (pnl === undefined || pnl === 0) return "fill";
  return pnl > 0 ? "win" : "loss";
}

/** Sound is on unless it was switched off. */
export function soundEnabled(storage: KeyValueStorage): boolean {
  return storage.getItem(STORAGE_KEY) !== "off";
}

export function setSoundEnabled(storage: KeyValueStorage, on: boolean): void {
  storage.setItem(STORAGE_KEY, on ? "on" : "off");
}

let audio: AudioContext | null = null;

/**
 * Plays a sound if sound is on. Browsers only allow audio after a click or key
 * press on the page, so a sound before that is skipped without complaint.
 */
export function playSound(name: SoundName): void {
  if (!soundEnabled(localStorage)) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const now = audio.currentTime;
    for (const note of SOUNDS[name]) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = note.frequency;
      // Fade in and out over a few milliseconds so the note doesn't click.
      gain.gain.setValueAtTime(0, now + note.start);
      gain.gain.linearRampToValueAtTime(note.volume, now + note.start + 0.01);
      gain.gain.linearRampToValueAtTime(0, now + note.start + note.length);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(now + note.start);
      oscillator.stop(now + note.start + note.length + 0.02);
    }
  } catch {
    // No audio on this device or browser: the app works the same without it.
  }
}
