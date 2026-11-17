import type { EarningsMoves } from "./marketApi";

const percent = (fraction: number, signed = false) =>
  `${signed ? (fraction < 0 ? "−" : "+") : ""}${(Math.abs(fraction) * 100).toFixed(1)}%`;

/**
 * Whether options are pricing in a bigger or smaller move than the stock has
 * usually made: within 20% either way counts as about usual.
 */
export function comparedWithUsual(
  expected: number,
  usual: number,
): "more" | "less" | "about" {
  if (expected > usual * 1.2) return "more";
  if (expected < usual * 0.8) return "less";
  return "about";
}

/**
 * "After its last 4 reports it moved +8.7%, −1.8%, −5.5%, −3.2% (±4.8% on
 * average)." plus, when the expected move is known, how it compares.
 */
export function historySentence(
  history: EarningsMoves,
  expected?: number,
): string {
  if (history.averageAbs === null) return "";
  const count = history.moves.length;
  const list = history.moves.map((move) => percent(move.change, true));
  let text = `After its last ${count === 1 ? "report" : `${count} reports`} it moved ${list.join(", ")} (±${percent(history.averageAbs)} on average).`;
  if (expected !== undefined) {
    const compared = comparedWithUsual(expected, history.averageAbs);
    text +=
      compared === "more"
        ? ` Options expect more than usual this time (±${percent(expected)}).`
        : compared === "less"
          ? ` Options expect less than usual this time (±${percent(expected)}).`
          : ` Options expect about the usual move (±${percent(expected)}).`;
  }
  return text;
}

/** The short form for the earnings card, e.g. "±4.8% usual". */
export function usualText(history: EarningsMoves): string {
  return history.averageAbs === null
    ? ""
    : `±${percent(history.averageAbs)} usual`;
}
