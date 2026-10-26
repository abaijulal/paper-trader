import { describe, expect, it } from "vitest";
import type { Candle } from "./marketApi";
import { scanSymbol } from "./signals";

function candles(closes: number[], lastVolume = 1000): Candle[] {
  return closes.map((close, index) => ({
    time: index * 86400,
    open: close,
    high: close,
    low: close,
    close,
    volume: index === closes.length - 1 ? lastVolume : 1000,
  }));
}

const titles = (closes: number[], lastVolume?: number) =>
  scanSymbol("TEST", candles(closes, lastVolume)).ideas.map((i) => i.title);

describe("signal scanner", () => {
  it("spots an oversold stock after a hard fall", () => {
    const closes = [
      ...Array.from({ length: 220 }, () => 100),
      ...Array.from({ length: 30 }, (_, index) => 100 - index * 1.5),
    ];
    expect(
      titles(closes).some((t) => t.startsWith("TEST looks oversold")),
    ).toBe(true);
  });

  it("spots a 52-week high in a steady climb", () => {
    const closes = Array.from({ length: 250 }, (_, index) => 100 + index * 0.2);
    expect(titles(closes)).toContain("TEST is at a 52-week high");
  });

  it("spots unusual volume and a big day", () => {
    const closes = [...Array.from({ length: 249 }, () => 100), 105];
    const found = titles(closes, 3000);
    expect(found).toContain("TEST has unusual volume (3.0× normal)");
    expect(found).toContain("TEST jumped 5.0% today");
  });

  it("reports where a quiet stock stands without inventing ideas", () => {
    const quiet = Array.from(
      { length: 250 },
      (_, index) => 100 + Math.sin(index / 3),
    );
    const { snapshot } = scanSymbol("TEST", candles(quiet));
    expect(snapshot.rsi).not.toBeNull();
    expect(snapshot.versus200).toBeCloseTo(0, 1);
  });
});
