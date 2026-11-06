import { describe, expect, it } from "vitest";
import { DEFAULT_MINIS, extraCharts, loadChartSetup } from "./miniCharts";

const storage = (values: Record<string, string>) => ({
  getItem: (key: string) => values[key] ?? null,
});

describe("multi-chart layout", () => {
  it("starts with one chart and three ready-made extras", () => {
    const setup = loadChartSetup(storage({}));
    expect(setup.layout).toBe(1);
    expect(setup.minis).toEqual(DEFAULT_MINIS);
  });

  it("shows the main chart plus 0, 1, or 3 extras", () => {
    expect(extraCharts(1)).toBe(0);
    expect(extraCharts(2)).toBe(1);
    expect(extraCharts(4)).toBe(3);
  });

  it("keeps a saved layout and charts, fixing anything broken", () => {
    const setup = loadChartSetup(
      storage({
        "paper-chart-layout-v1": "4",
        "paper-mini-charts-v1": JSON.stringify([
          { symbol: "AMD", timeframe: "15m" },
          { symbol: "not a ticker", timeframe: "5m" },
          { symbol: "TSLA", timeframe: "3m" },
        ]),
      }),
    );
    expect(setup.layout).toBe(4);
    expect(setup.minis).toEqual([
      { symbol: "AMD", timeframe: "15m" },
      DEFAULT_MINIS[1],
      DEFAULT_MINIS[2],
    ]);
    expect(
      loadChartSetup(storage({ "paper-chart-layout-v1": "3" })).layout,
    ).toBe(1);
  });
});
