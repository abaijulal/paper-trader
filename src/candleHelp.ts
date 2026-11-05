import { element } from "./dom";

const SEEN_KEY = "paper-candle-help-seen-v1";

/**
 * The "How to read a candle" pop-up on Practice: a labeled drawing of a green
 * and a red candle. Opens by itself once, the first time Practice is opened.
 */
export function createCandleHelp() {
  const layer = element("candle-help");
  const opener = element("candle-help-open");
  const closer = element("candle-help-close");

  function open() {
    layer.hidden = false;
    closer.focus();
    try {
      localStorage.setItem(SEEN_KEY, "yes");
    } catch {
      // Without storage it may open again next visit; that's harmless.
    }
  }

  function close() {
    if (layer.hidden) return;
    layer.hidden = true;
    opener.focus();
  }

  opener.addEventListener("click", open);
  closer.addEventListener("click", close);
  // A click on the dimmed background (not the card) closes it.
  layer.addEventListener("click", (event) => {
    if (event.target === layer) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  return {
    /** Opens the pop-up if this browser has never seen it. */
    openFirstTime() {
      let seen = true;
      try {
        seen = localStorage.getItem(SEEN_KEY) === "yes";
      } catch {
        // Without storage, don't pop up on every visit.
      }
      if (!seen) open();
    },
  };
}
