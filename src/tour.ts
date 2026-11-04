/** One stop on the first-visit tour: a spot on the Home page and what to say about it. */
export interface TourStep {
  /** CSS selector of the element to highlight. */
  target: string;
  title: string;
  text: string;
}

/**
 * Answers what first-time users asked in the 10/27 feedback: what the Home
 * numbers mean, which ticker to start with, and when a trade counts.
 */
export const TOUR_STEPS: TourStep[] = [
  {
    target: ".hero",
    title: "Your practice account",
    text: "You start with $100,000 of pretend money, so nothing here is real. Account value is your cash plus what your stocks are worth right now. Open P&L is the profit or loss on stocks you still hold; Realized P&L is what you locked in by selling. Total return compares everything with the $100,000 you started with.",
  },
  {
    target: "#symbol-form",
    title: "Pick a stock",
    text: "Type a ticker and press Go to open its chart. Not sure where to start? Try SPY, which follows the whole S&P 500, or a company you know, like AAPL (Apple) or TSLA (Tesla).",
  },
  {
    target: ".side-nav",
    title: "The pages",
    text: "New to trading? Start here, at the top, has five short beginner lessons. Trade has the chart and the buy and sell buttons. Options trades calls and puts. Log lists every trade, Analysis shows how they went, Strategies tests a plan on years of prices, Ideas spots chart signals, Practice is a quick chart-reading game, and Sentiment shows the market's mood.",
  },
  {
    target: ".home-positions",
    title: "When a trade counts",
    text: "A trade is recorded the moment it fills. A market order fills as soon as you press Buy or Sell; a limit order waits until the price reaches your limit. Once it fills, a notice pops up, the stock appears here, and the trade is listed under Recent trades (to the right) and on the Log page.",
  },
  {
    target: "#tour-button",
    title: "Help is always here",
    text: "On the Trade page, the small ⓘ buttons explain indicators and order types in plain words. Press ? up here to see this tour again.",
  },
];

const SEEN_KEY = "paper-tour-seen-v1";

export function hasSeenTour(storage: Pick<Storage, "getItem">): boolean {
  try {
    return storage.getItem(SEEN_KEY) === "yes";
  } catch {
    // Without storage, don't show the tour on every visit.
    return true;
  }
}

export function markTourSeen(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(SEEN_KEY, "yes");
  } catch {
    // Without storage the tour may show again next time; that's harmless.
  }
}

const GAP = 12;

/**
 * Walks through TOUR_STEPS, dimming the page around each target with a card
 * beside it. The last step's button calls `onTryStock` to open a first chart.
 */
export function startTour(onTryStock: () => void): void {
  document.querySelector(".tour-layer")?.remove();
  const layer = document.createElement("div");
  layer.className = "tour-layer";
  const spotlight = document.createElement("div");
  spotlight.className = "tour-spotlight";
  const card = document.createElement("section");
  card.className = "tour-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "tour-title");
  layer.append(spotlight, card);
  document.body.append(layer);

  let index = 0;

  function finish(tryStock: boolean) {
    markTourSeen(localStorage);
    layer.remove();
    window.removeEventListener("resize", place);
    document.removeEventListener("keydown", onKey);
    if (tryStock) onTryStock();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") finish(false);
  }

  function button(text: string, className: string, onClick: () => void) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.textContent = text;
    element.addEventListener("click", onClick);
    return element;
  }

  /** Puts the spotlight over the target and the card below it, or above if there's no room. */
  function place() {
    const target = document.querySelector(TOUR_STEPS[index].target);
    if (!target) return;
    const box = target.getBoundingClientRect();
    Object.assign(spotlight.style, {
      top: `${box.top - 6}px`,
      left: `${box.left - 6}px`,
      width: `${box.width + 12}px`,
      height: `${box.height + 12}px`,
    });
    const cardBox = card.getBoundingClientRect();
    const roomBelow = window.innerHeight - box.bottom;
    let top =
      roomBelow > cardBox.height + GAP * 2
        ? box.bottom + GAP
        : box.top - cardBox.height - GAP;
    let left = box.left;
    // A tall, narrow target (the left rail) gets the card beside it.
    if (top < GAP) {
      top = Math.max(GAP, box.top);
      left = box.right + GAP;
    }
    left = Math.min(left, window.innerWidth - cardBox.width - GAP);
    card.style.top = `${Math.max(GAP, top)}px`;
    card.style.left = `${Math.max(GAP, left)}px`;
  }

  function show() {
    const step = TOUR_STEPS[index];
    const last = index === TOUR_STEPS.length - 1;
    document.querySelector(step.target)?.scrollIntoView({ block: "nearest" });

    const count = document.createElement("p");
    count.className = "tour-count";
    count.textContent = `${index + 1} of ${TOUR_STEPS.length}`;
    const title = document.createElement("h2");
    title.id = "tour-title";
    title.textContent = step.title;
    const text = document.createElement("p");
    text.textContent = step.text;

    const actions = document.createElement("div");
    actions.className = "tour-actions";
    actions.append(
      button(last ? "Close" : "Skip tour", "text-button", () => finish(false)),
    );
    if (index > 0) {
      actions.append(
        button("Back", "ghost-button", () => {
          index -= 1;
          show();
        }),
      );
    }
    const next = last
      ? button("Try SPY now", "primary-button", () => finish(true))
      : button("Next", "primary-button", () => {
          index += 1;
          show();
        });
    actions.append(next);

    card.replaceChildren(count, title, text, actions);
    place();
    next.focus();
  }

  window.addEventListener("resize", place);
  document.addEventListener("keydown", onKey);
  show();
}
