import type { KeyValueStorage } from "./portfolio";

const STORAGE_KEY = "paper-desktop-alerts-v1";

/** What the browser allows: Notification.permission, or "unsupported" without notifications. */
export type Permission = NotificationPermission | "unsupported";

/** The switch's state, combining your choice with what the browser allows. */
export type DesktopState = "unsupported" | "off" | "on" | "blocked";

export function desktopWanted(storage: KeyValueStorage): boolean {
  return storage.getItem(STORAGE_KEY) === "on";
}

export function setDesktopWanted(storage: KeyValueStorage, on: boolean): void {
  storage.setItem(STORAGE_KEY, on ? "on" : "off");
}

export function desktopState(
  wanted: boolean,
  permission: Permission,
): DesktopState {
  if (permission === "unsupported") return "unsupported";
  if (permission === "denied") return "blocked";
  return wanted && permission === "granted" ? "on" : "off";
}

/**
 * Whether to send a desktop notification: only when it's switched on, the
 * browser allows it, and you aren't looking at the app (it's in another tab
 * or behind other windows). In front, the in-app message and sound do.
 */
export function shouldNotify(options: {
  wanted: boolean;
  permission: Permission;
  hidden: boolean;
  focused: boolean;
}): boolean {
  return (
    desktopState(options.wanted, options.permission) === "on" &&
    (options.hidden || !options.focused)
  );
}

/** "AAPL reached $355.00 …" without the leading emoji, which notifications show oddly. */
export function notificationText(message: string): string {
  return message.replace(/^\p{Extended_Pictographic}️?\s*/u, "");
}

export const permissionNow = (): Permission =>
  typeof Notification === "undefined" ? "unsupported" : Notification.permission;

/**
 * Shows a desktop notification when `shouldNotify` says so. Clicking it
 * brings the app forward and runs `onClick` (opening the stock).
 */
export function notifyDesktop(
  title: string,
  message: string,
  tag: string,
  onClick: () => void,
): void {
  if (
    !shouldNotify({
      wanted: desktopWanted(localStorage),
      permission: permissionNow(),
      hidden: document.hidden,
      focused: document.hasFocus(),
    })
  ) {
    return;
  }
  try {
    const note = new Notification(title, {
      body: notificationText(message),
      tag,
    });
    note.onclick = () => {
      window.focus();
      onClick();
      note.close();
    };
  } catch {
    // Some browsers only allow notifications from a service worker; the in-app message still shows.
  }
}
