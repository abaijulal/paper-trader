/** What a key does on the Trade page. */
export type ShortcutAction =
  | { kind: "timeframe"; timeframe: string }
  | { kind: "focus"; target: "buy" | "sell" | "shares" | "search" }
  | { kind: "toggle"; target: "indicators" | "watchlist" | "replay" }
  | { kind: "zoom"; target: "in" | "out" | "fit" }
  | { kind: "close" }
  | { kind: "help" };

export interface Shortcut {
  /** How the key is shown in the list. */
  keys: string;
  does: string;
}

/** The list shown by the ? key, in the order they're worth learning. */
export const SHORTCUTS: Shortcut[] = [
  { keys: "1 – 5", does: "Candle size: 1m, 5m, 15m, 1h, 1D" },
  { keys: "B", does: "Jump to the Buy button (Enter places the order)" },
  { keys: "S", does: "Jump to the Sell / Short button" },
  { keys: "Q", does: "Jump to the Shares box" },
  { keys: "/", does: "Search for a ticker" },
  { keys: "I", does: "Open or close Indicators" },
  { keys: "W", does: "Show or hide the watchlist" },
  { keys: "R", does: "Open Replay, or leave it" },
  { keys: "+  −  0", does: "Zoom in, zoom out, fit all candles" },
  { keys: "Space  →", does: "In replay: play or pause, step one candle" },
  { keys: "Esc", does: "Close panels and leave a text box" },
  { keys: "?", does: "Show or hide this list" },
];

const TIMEFRAMES = ["1m", "5m", "15m", "1h", "1D"];

export interface KeyPress {
  key: string;
  /** Ctrl, Cmd, or Alt is held: leave the browser's own shortcuts alone. */
  modified: boolean;
  /** The key was typed into a text box, select, or textarea. */
  typing: boolean;
  /** A bar replay is running; candle sizes would end it, so they're off. */
  replaying: boolean;
}

/** The action for a key press on the Trade page, or null when it isn't a shortcut. */
export function shortcutFor(press: KeyPress): ShortcutAction | null {
  if (press.modified) return null;
  if (press.key === "Escape") return { kind: "close" };
  if (press.typing) return null;
  const key = press.key.length === 1 ? press.key.toLowerCase() : press.key;
  const timeframe = TIMEFRAMES[Number(key) - 1];
  if (timeframe) {
    return press.replaying ? null : { kind: "timeframe", timeframe };
  }
  switch (key) {
    case "b":
      return { kind: "focus", target: "buy" };
    case "s":
      return { kind: "focus", target: "sell" };
    case "q":
      return { kind: "focus", target: "shares" };
    case "/":
      return { kind: "focus", target: "search" };
    case "i":
      return { kind: "toggle", target: "indicators" };
    case "w":
      return { kind: "toggle", target: "watchlist" };
    case "r":
      return { kind: "toggle", target: "replay" };
    case "+":
    case "=":
      return { kind: "zoom", target: "in" };
    case "-":
      return { kind: "zoom", target: "out" };
    case "0":
      return { kind: "zoom", target: "fit" };
    case "?":
      return { kind: "help" };
    default:
      return null;
  }
}
