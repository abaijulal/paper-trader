/**
 * Sectors for popular stocks. The price service doesn't say which sector a
 * stock is in, so this covers the ones the app suggests; others show as "Other".
 */
const SECTORS: Record<string, string> = {
  AAPL: "Tech",
  MSFT: "Tech",
  NVDA: "Tech",
  AMD: "Tech",
  AVGO: "Tech",
  INTC: "Tech",
  QCOM: "Tech",
  ORCL: "Tech",
  CRM: "Tech",
  ADBE: "Tech",
  MU: "Tech",
  PLTR: "Tech",
  TSM: "Tech",
  GOOGL: "Communication",
  GOOG: "Communication",
  META: "Communication",
  NFLX: "Communication",
  DIS: "Communication",
  T: "Communication",
  VZ: "Communication",
  AMZN: "Consumer",
  TSLA: "Consumer",
  HD: "Consumer",
  NKE: "Consumer",
  MCD: "Consumer",
  SBUX: "Consumer",
  WMT: "Consumer staples",
  COST: "Consumer staples",
  KO: "Consumer staples",
  PEP: "Consumer staples",
  PG: "Consumer staples",
  JPM: "Banks & finance",
  BAC: "Banks & finance",
  GS: "Banks & finance",
  MS: "Banks & finance",
  WFC: "Banks & finance",
  V: "Banks & finance",
  MA: "Banks & finance",
  PYPL: "Banks & finance",
  COIN: "Banks & finance",
  XOM: "Energy",
  CVX: "Energy",
  COP: "Energy",
  UNH: "Health",
  JNJ: "Health",
  PFE: "Health",
  LLY: "Health",
  MRK: "Health",
  ABBV: "Health",
  BA: "Industrials",
  CAT: "Industrials",
  GE: "Industrials",
  UPS: "Industrials",
  SPY: "Index funds",
  QQQ: "Index funds",
  IWM: "Index funds",
  DIA: "Index funds",
  VOO: "Index funds",
  VTI: "Index funds",
};

export function sectorOf(symbol: string): string {
  return SECTORS[symbol] ?? "Other";
}

/** Stocks shown on the market map: every listed stock except index funds (and GOOG, a twin of GOOGL). */
export const MAP_STOCKS = Object.keys(SECTORS).filter(
  (symbol) => SECTORS[symbol] !== "Index funds" && symbol !== "GOOG",
);
