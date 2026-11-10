import { element } from "./dom";
import { direction, formatSignedMoney } from "./format";
import { store } from "./store";
import { dismiss, wasDismissed, weekLabel, weeklyReview } from "./weeklyReview";

/** The "Last week" card on Home, shown until "Got it" is pressed. */
export function createWeeklyReviewCard(
  openReport: (weekStart: string) => void,
) {
  const card = element("weekly-review");
  let shownWeek = "";
  /** The trades and day last reviewed; prices tick often, but this only changes with trades or the date. */
  let reviewedKey: [unknown, string] = [null, ""];

  function number(name: string, value: string, className = "") {
    const box = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = name;
    const detail = document.createElement("dd");
    detail.textContent = value;
    if (className) detail.className = className;
    box.append(term, detail);
    return box;
  }

  function render() {
    const today = new Date().toDateString();
    if (reviewedKey[0] === store.account.trades && reviewedKey[1] === today) {
      return;
    }
    reviewedKey = [store.account.trades, today];
    const review = weeklyReview(store.account.trades, Date.now());
    card.hidden = !review || wasDismissed(localStorage, review.weekStart);
    if (!review || card.hidden) return;
    shownWeek = review.weekStart;
    element("weekly-review-dates").textContent = weekLabel(review.weekStart);

    const tradeName = (trade: NonNullable<typeof review.best>) =>
      `${trade.label} ${formatSignedMoney(trade.pnl)}`;
    element("weekly-review-numbers").replaceChildren(
      review.closed === 0
        ? number("P&L", "No closed trades")
        : number("P&L", formatSignedMoney(review.pnl), direction(review.pnl)),
      number("Trades", String(review.trades)),
      number(
        "Win rate",
        review.winRate === null ? "—" : `${Math.round(review.winRate * 100)}%`,
      ),
      number("Grade", review.overall ?? "—"),
      ...(review.best ? [number("Best", tradeName(review.best), "up")] : []),
      ...(review.worst
        ? [number("Worst", tradeName(review.worst), "down")]
        : []),
    );
    element("weekly-review-list").replaceChildren(
      ...review.slipped.map((line) => {
        const item = document.createElement("li");
        item.textContent = line;
        return item;
      }),
    );
    element("weekly-review-focus").textContent =
      `This week, work on: ${review.focus}`;
  }

  element("weekly-review-close").addEventListener("click", () => {
    dismiss(localStorage, shownWeek);
    card.hidden = true;
  });
  element("weekly-review-report").addEventListener("click", () =>
    openReport(shownWeek),
  );

  return { render };
}
