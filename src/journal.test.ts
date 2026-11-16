import { describe, expect, it } from "vitest";
import {
  JOURNAL_MAX,
  newAccount,
  placeMarketOrder,
  setTradeJournal,
} from "./portfolio";
import { closedTrades, journalEntries } from "./tradeStats";

/** Buys and sells 10 shares of `symbol`, starting at `time`. */
function roundTrip(account = newAccount(), symbol = "AAPL", time = 1000) {
  const bought = placeMarketOrder(
    account,
    { symbol, side: "buy", quantity: 10 },
    100,
    time,
  );
  return placeMarketOrder(
    bought,
    { symbol, side: "sell", quantity: 10 },
    105,
    time + 60_000,
  );
}

describe("trade notes", () => {
  it("saves a trimmed note on the chosen trade only", () => {
    const account = roundTrip();
    const [sell, buy] = account.trades;
    const noted = setTradeJournal(account, sell.id, "  Sold too early.  ");
    expect(noted.trades[0].journal).toBe("Sold too early.");
    expect(noted.trades[1]).toEqual(buy);
  });

  it("removes the note when it's cleared", () => {
    const account = roundTrip();
    const id = account.trades[0].id;
    const cleared = setTradeJournal(
      setTradeJournal(account, id, "Chased it."),
      id,
      "   ",
    );
    expect("journal" in cleared.trades[0]).toBe(false);
  });

  it("caps a long note", () => {
    const account = roundTrip();
    const noted = setTradeJournal(
      account,
      account.trades[0].id,
      "x".repeat(JOURNAL_MAX + 50),
    );
    expect(noted.trades[0].journal).toHaveLength(JOURNAL_MAX);
  });

  it("leaves the account alone for a trade that isn't there", () => {
    const account = roundTrip();
    expect(setTradeJournal(account, "missing", "Hi").trades).toEqual(
      account.trades,
    );
  });

  it("lists closed trades that have a note, newest first", () => {
    let account = roundTrip(newAccount(), "AAPL", 1000);
    account = roundTrip(account, "MSFT", 500_000);
    account = roundTrip(account, "TSLA", 900_000);
    const [tsla, , msft, , aapl] = account.trades;
    account = setTradeJournal(account, aapl.id, "Waited for the setup.");
    account = setTradeJournal(account, tsla.id, "No plan.");
    expect(msft.symbol).toBe("MSFT");
    const entries = journalEntries(closedTrades(account.trades));
    expect(entries.map((trade) => [trade.symbol, trade.journal])).toEqual([
      ["TSLA", "No plan."],
      ["AAPL", "Waited for the setup."],
    ]);
  });
});
