import { lastValue, sma } from "./indicators";

/** One part of the fear & greed gauge: 0 is extreme fear, 100 extreme greed. */
export interface GaugePart {
  name: string;
  score: number;
  /** The measured value, in words. */
  reading: string;
  /** What it means, in plain words. */
  meaning: string;
}

const clamp = (value: number) => Math.max(0, Math.min(100, value));
const percent = (fraction: number) =>
  `${fraction >= 0 ? "+" : "−"}${Math.abs(fraction * 100).toFixed(1)}%`;

/** The return over the last `days` trading days, as a fraction. */
function returnOver(closes: number[], days: number): number | null {
  if (closes.length <= days) return null;
  return closes[closes.length - 1] / closes[closes.length - 1 - days] - 1;
}

/** The VIX ("fear index") compared with its 50-day average: higher than usual means fear. */
export function volatilityPart(vixCloses: number[]): GaugePart | null {
  const average = lastValue(sma(vixCloses, 50));
  const now = vixCloses[vixCloses.length - 1];
  if (!average || !now) return null;
  const versus = now / average - 1;
  return {
    name: "Volatility (VIX)",
    score: clamp(50 - versus * 250),
    reading: `VIX ${now.toFixed(1)}, ${percent(versus)} vs its 50-day average`,
    meaning:
      versus > 0
        ? "Traders are paying more than usual to protect against drops."
        : "Traders are calm and paying less than usual for protection.",
  };
}

/** The S&P 500 compared with its 125-day average: well above means greed. */
export function momentumPart(indexCloses: number[]): GaugePart | null {
  const average = lastValue(sma(indexCloses, 125));
  const now = indexCloses[indexCloses.length - 1];
  if (!average || !now) return null;
  const versus = now / average - 1;
  return {
    name: "Market momentum",
    score: clamp(50 + versus * 1000),
    reading: `S&P 500 ${percent(versus)} vs its 125-day average`,
    meaning:
      versus > 0
        ? "The market is trending up over the past six months."
        : "The market is below its six-month trend.",
  };
}

/** How many sectors trade above their 50-day average: most of them means broad buying. */
export function breadthPart(sectorCloses: number[][]): GaugePart | null {
  const usable = sectorCloses.filter((closes) => closes.length >= 50);
  if (usable.length === 0) return null;
  const above = usable.filter(
    (closes) =>
      closes[closes.length - 1] > (lastValue(sma(closes, 50)) ?? Infinity),
  ).length;
  const share = above / usable.length;
  return {
    name: "Breadth",
    score: clamp(share * 100),
    reading: `${above} of ${usable.length} sectors above their 50-day average`,
    meaning:
      share >= 0.5
        ? "Buying is spread across most of the market, not just a few stocks."
        : "Most sectors are in short-term downtrends.",
  };
}

/** Stocks (SPY) vs Treasury bonds (TLT) over 20 trading days: money hiding in bonds means fear. */
export function safeHavenPart(
  stockCloses: number[],
  bondCloses: number[],
): GaugePart | null {
  const stocks = returnOver(stockCloses, 20);
  const bonds = returnOver(bondCloses, 20);
  if (stocks === null || bonds === null) return null;
  const gap = stocks - bonds;
  return {
    name: "Stocks vs bonds",
    score: clamp(50 + gap * 1000),
    reading: `Stocks ${percent(stocks)}, bonds ${percent(bonds)} over 4 weeks`,
    meaning:
      gap >= 0
        ? "Stocks beat safe-haven bonds lately: investors are taking risk."
        : "Bonds beat stocks lately: investors are seeking safety.",
  };
}

export function gaugeScore(parts: GaugePart[]): number | null {
  if (parts.length === 0) return null;
  return parts.reduce((sum, part) => sum + part.score, 0) / parts.length;
}

export function gaugeLabel(score: number): string {
  if (score < 25) return "Extreme fear";
  if (score < 45) return "Fear";
  if (score <= 55) return "Neutral";
  if (score <= 75) return "Greed";
  return "Extreme greed";
}
