import { describe, expect, it } from "vitest";
import { mistakeReport } from "./mistakes";
import {
  type Account,
  newAccount,
  placeMarketOrder,
  setTradeJournal,
} from "./portfolio";
import { closedTrades } from "./tradeStats";

/** Buys 10 of `symbol` at $100 and sells at `exit`, a minute apart. */
function roundTrip(
  account: Account,
  symbol: string,
  exit: number,
  time: number,
) {
  const bought = placeMarketOrder(
    account,
    { symbol, side: "buy", quantity: 10 },
    100,
    time,
  );
  return placeMarketOrder(
    bought,
    { symbol, side: "sell", quantity: 10 },
    exit,
    time + 60_000,
  );
}

/** Four closed trades: AAPL −$50, MSFT −$30, TSLA +$40, NVDA +$20 (not reviewed). */
function reviewedAccount() {
  let account = roundTrip(newAccount(), "AAPL", 95, 1_000_000);
  account = roundTrip(account, "MSFT", 97, 2_000_000);
  account = roundTrip(account, "TSLA", 104, 3_000_000);
  account = roundTrip(account, "NVDA", 102, 4_000_000);
  const sellOf = (symbol: string) =>
    account.trades.find((t) => t.symbol === symbol && t.side === "sell")!.id;
  account = setTradeJournal(account, sellOf("AAPL"), "", ["chased", "no-stop"]);
  account = setTradeJournal(account, sellOf("MSFT"), "Too early", ["chased"]);
  account = setTradeJournal(account, sellOf("TSLA"), "Waited for it", []);
  return account;
}

describe("mistake tags", () => {
  it("saves ticked mistakes with or without a note, once each", () => {
    let account = roundTrip(newAccount(), "AAPL", 95, 1);
    const id = account.trades[0].id;
    account = setTradeJournal(account, id, "", ["chased", "chased"]);
    expect(account.trades[0]).toMatchObject({ mistakes: ["chased"] });
    expect("journal" in account.trades[0]).toBe(false);
  });

  it("keeps the ticked mistakes when only the note changes", () => {
    let account = roundTrip(newAccount(), "AAPL", 95, 1);
    const id = account.trades[0].id;
    account = setTradeJournal(account, id, "First", ["revenge"]);
    account = setTradeJournal(account, id, "Second");
    expect(account.trades[0]).toMatchObject({
      journal: "Second",
      mistakes: ["revenge"],
    });
    account = setTradeJournal(account, id, "Second", []);
    expect("mistakes" in account.trades[0]).toBe(false);
  });

  it("counts each mistake and what it cost, costliest first", () => {
    const report = mistakeReport(closedTrades(reviewedAccount().trades));
    expect(report.rows).toEqual([
      { id: "chased", name: "Chased the entry", trades: 2, pnl: -80 },
      {
        id: "no-stop",
        name: "No stop, or moved my stop",
        trades: 1,
        pnl: -50,
      },
    ]);
  });

  it("compares reviewed trades with and without a mistake", () => {
    const report = mistakeReport(closedTrades(reviewedAccount().trades));
    expect(report.reviewed).toBe(3);
    expect(report.withMistakes).toEqual({ trades: 2, average: -40 });
    expect(report.clean).toEqual({ trades: 1, average: 40 });
  });

  it("is empty before any review", () => {
    const account = roundTrip(newAccount(), "AAPL", 95, 1);
    expect(mistakeReport(closedTrades(account.trades))).toEqual({
      rows: [],
      reviewed: 0,
      clean: { trades: 0, average: null },
      withMistakes: { trades: 0, average: null },
    });
  });
});
