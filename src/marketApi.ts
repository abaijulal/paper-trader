import type { ChartData, Quote, Timeframe } from "../server/marketData";

export type { Candle, ChartData, Quote, Timeframe } from "../server/marketData";

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  const body = (await response.json()) as T | { error: string };
  if (typeof body === "object" && body !== null && "error" in body) {
    throw new Error(body.error);
  }
  return body as T;
}

export function fetchChart(
  symbol: string,
  timeframe: Timeframe,
): Promise<ChartData> {
  return getJson(`/api/chart?${new URLSearchParams({ symbol, timeframe })}`);
}

export async function fetchQuotes(symbols: string[]): Promise<Quote[]> {
  const query = new URLSearchParams({ symbols: symbols.join(",") });
  return (await getJson<{ quotes: Quote[] }>(`/api/quotes?${query}`)).quotes;
}
