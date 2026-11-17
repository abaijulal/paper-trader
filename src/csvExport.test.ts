import { describe, expect, it } from "vitest";
import {
  closedTradesCsv,
  csvCell,
  exportFileName,
  newYorkTimestamp,
  toCsv,
  tradesCsv,
} from "./csvExport";
import { newAccount, placeMarketOrder, setTradeJournal } from "./portfolio";
import { closedTrades } from "./tradeStats";

// 10:00 AM and 10:30 AM in New York on Mon Nov 16 2026 (UTC-5).
const OPEN = Date.UTC(2026, 10, 16, 15, 0);
const CLOSE = Date.UTC(2026, 10, 16, 15, 30);

function roundTrip() {
  let account = placeMarketOrder(
    newAccount(),
    {
      symbol: "AAPL",
      side: "buy",
      quantity: 10,
      stopLoss: 95,
      setup: "Breakout",
      reason: 'Broke "the" high, finally',
    },
    100,
    OPEN,
  );
  account = placeMarketOrder(
    account,
    { symbol: "AAPL", side: "sell", quantity: 10 },
    104.5,
    CLOSE,
  );
  return setTradeJournal(account, account.trades[0].id, "=Too early", [
    "sold-early",
  ]);
}

describe("CSV export", () => {
  it("quotes cells with commas, quotes, or line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });

  it("keeps text from running as a spreadsheet formula", () => {
    expect(csvCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("+1 more")).toBe("'+1 more");
  });

  it("writes numbers plainly, to the cent, and blanks for nothing", () => {
    expect(csvCell(-45.678)).toBe("-45.68");
    expect(csvCell(100000)).toBe("100000");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(Number.NaN)).toBe("");
  });

  it("joins rows with the line endings Excel expects", () => {
    expect(toCsv(["A", "B"], [[1, "x"]])).toBe("A,B\r\n1,x");
  });

  it("shows times in New York", () => {
    expect(newYorkTimestamp(OPEN)).toBe("2026-11-16 10:00:00");
  });

  it("lists every trade oldest first with its details", () => {
    const lines = tradesCsv(roundTrip().trades).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "Time (New York),Action,Symbol,Instrument,Quantity,Price,Total,Realized P&L,Stop,Target,Setup,Mood,Reason,Filled by,Note,Mistakes",
    );
    expect(lines[1]).toBe(
      '2026-11-16 10:00:00,Buy,AAPL,Stock,10,100,1000,,95,,Breakout,,"Broke ""the"" high, finally",,,',
    );
    expect(lines[2]).toBe(
      "2026-11-16 10:30:00,Sell,AAPL,Stock,10,104.5,1045,45,95,,,,,,'=Too early,Sold a winner too early",
    );
  });

  it("gives one row per closed trade with its result and review", () => {
    const lines = closedTradesCsv(closedTrades(roundTrip().trades)).split(
      "\r\n",
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      '2026-11-16 10:00:00,2026-11-16 10:30:00,30 min,AAPL,Stock,10,100,104.5,45,4.5,by hand,Yes,Breakout,,"Broke ""the"" high, finally",\'=Too early,Sold a winner too early',
    );
  });

  it("is just the header with no trades", () => {
    expect(tradesCsv([]).split("\r\n")).toHaveLength(1);
  });

  it("names the file for the day", () => {
    expect(exportFileName("trades", OPEN)).toBe(
      "paper-trader-trades-2026-11-16.csv",
    );
  });
});
