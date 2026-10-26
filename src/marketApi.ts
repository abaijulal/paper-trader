import type { ChartData, Timeframe } from "../server/marketData";

export type { Candle, ChartData, Timeframe } from "../server/marketData";

export async function fetchChart(
  symbol: string,
  timeframe: Timeframe,
): Promise<ChartData> {
  const query = new URLSearchParams({ symbol, timeframe });
  const response = await fetch(`/api/chart?${query}`);
  const body = (await response.json()) as ChartData | { error: string };
  if ("error" in body) {
    throw new Error(body.error);
  }
  return body;
}
