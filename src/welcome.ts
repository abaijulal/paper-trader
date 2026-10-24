import { loadEntries } from "./entries";
import { element } from "./ui";

const WELCOMED_KEY = "voice-journal.welcomed";

function hasBeenWelcomed(): boolean {
  try {
    return localStorage.getItem(WELCOMED_KEY) === "yes";
  } catch {
    return false;
  }
}

/** Shows a short intro the first time someone opens the app with no entries. */
export function initWelcome(): void {
  const welcome = element<HTMLDivElement>("welcome");
  const startButton = element<HTMLButtonElement>("welcome-start");
  if (hasBeenWelcomed() || loadEntries(localStorage).length > 0) {
    return;
  }
  welcome.hidden = false;
  startButton.focus();
  startButton.addEventListener("click", () => {
    try {
      localStorage.setItem(WELCOMED_KEY, "yes");
    } catch {
      // Without storage the intro shows again next time, which is harmless.
    }
    welcome.hidden = true;
    window.location.hash = "#today";
    element<HTMLButtonElement>("record-button").focus();
  });
}
