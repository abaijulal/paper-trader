import {
  type BotTrade,
  botTradesForDay,
  BOTS,
  loadMatches,
  type MatchDay,
  outcomeOf,
  recordDay,
  saveMatches,
  sessions,
  weekTally,
} from "./botRival";
import { cell, element, setSigned } from "./dom";
import { startOfDayValue } from "./equityHistory";
import { formatMoney, formatSignedMoney } from "./format";
import { type Candle, fetchChart } from "./marketApi";
import { equity } from "./portfolio";
import { weekStartOf } from "./reportCard";
import { store } from "./store";
import { watchlist } from "./watchlist";

const BOT_KEY = "paper-bot-choice-v1";
/** The bot trades at most this many watchlist stocks, to keep loading quick. */
const MAX_STOCKS = 10;
/** Reuse fetched candles for this long. */
const FRESH_MS = 60_000;
const REASONS: Record<BotTrade["reason"], string> = {
  target: "Hit target",
  stop: "Stopped out",
  time: "Gave up (time)",
  end: "Closed at day's end",
};

/** Candle times are New York clock times written as UTC. */
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});
const dayName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
/** True if any price the app has seen says the market is open now. */
const marketOpen = () =>
  Object.values(store.quotes).some((quote) => quote.marketOpen);
const newYorkToday = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/** The Beat the bot view on Analysis: you against a rule-following bot, today. */
export function createBotPanel() {
  let botId = BOTS[0].id;
  try {
    const saved = localStorage.getItem(BOT_KEY);
    if (BOTS.some((bot) => bot.id === saved)) botId = saved!;
  } catch {
    // Start with the first bot.
  }
  let matches = loadMatches(localStorage);
  let candles: { at: number; bySymbol: Map<string, Candle[]> } | null = null;
  let loading = false;
  const status = element("bot-status");
  const select = element<HTMLSelectElement>("bot-choice");

  select.replaceChildren(...BOTS.map((bot) => new Option(bot.name, bot.id)));
  select.value = botId;
  select.addEventListener("change", () => {
    botId = select.value;
    try {
      localStorage.setItem(BOT_KEY, botId);
    } catch {
      // The choice lasts until the page closes.
    }
    void render();
  });

  async function loadCandles(): Promise<Map<string, Candle[]>> {
    if (candles && Date.now() - candles.at < FRESH_MS) return candles.bySymbol;
    const symbols = watchlist.symbols.slice(0, MAX_STOCKS);
    const results = await Promise.all(
      symbols.map((symbol) =>
        fetchChart(symbol, "5m")
          .then((chart) => [symbol, chart.candles] as const)
          .catch(() => null),
      ),
    );
    const bySymbol = new Map(
      results.filter((result) => result !== null) as [string, Candle[]][],
    );
    candles = { at: Date.now(), bySymbol };
    return bySymbol;
  }

  function renderTrades(trades: BotTrade[]) {
    element("bot-trades").replaceChildren(
      ...trades.map((trade) => {
        const row = document.createElement("tr");
        row.append(
          cell(`${clock.format(trade.entryTime * 1000)} ET`),
          cell(trade.symbol, "symbol"),
          cell(formatMoney(trade.entryPrice)),
          cell(formatMoney(trade.exitPrice)),
          cell(REASONS[trade.reason], "muted"),
          cell(formatSignedMoney(trade.pnl), trade.pnl >= 0 ? "up" : "down"),
        );
        return row;
      }),
    );
    element("bot-trades-empty").hidden = trades.length > 0;
  }

  async function render() {
    const bot = BOTS.find((item) => item.id === botId) ?? BOTS[0];
    element("bot-rules").textContent = bot.rules;
    if (loading) return;
    loading = true;
    status.textContent = `Running ${bot.name} on your watchlist…`;
    try {
      const bySymbol = await loadCandles();
      if (bySymbol.size === 0) throw new Error("no prices loaded");
      const days = sessions([...bySymbol.values()].flat());
      const day = days.sort()[days.length - 1];
      const trades = [...bySymbol]
        .flatMap(([symbol, list]) => botTradesForDay(symbol, list, bot, day))
        .sort((a, b) => a.entryTime - b.entryTime);
      const botPnl = trades.reduce((sum, trade) => sum + trade.pnl, 0);
      const isToday = day === newYorkToday();

      let you: number | null = null;
      if (isToday) {
        const start = startOfDayValue(store.history, new Date());
        you = start === null ? 0 : equity(store.account, store.prices) - start;
        const match: MatchDay = { date: day, botId: bot.id, you, bot: botPnl };
        matches = recordDay(matches, match);
        saveMatches(localStorage, matches);
      } else {
        you =
          matches.find((item) => item.date === day && item.botId === bot.id)
            ?.you ?? null;
      }

      element("bot-day").textContent = isToday
        ? `Today, ${dayName(day)}`
        : `Market closed today. Last trading day: ${dayName(day)}`;
      if (you === null) {
        element("bot-you").textContent = "—";
        element("bot-you").className = "muted";
      } else {
        setSigned("bot-you", you, formatSignedMoney(you));
      }
      setSigned("bot-bot", botPnl, formatSignedMoney(botPnl));
      element("bot-bot-label").textContent = bot.name;
      const verdict = element("bot-verdict");
      if (you === null) {
        verdict.textContent = `You didn't play that day. ${bot.name} made ${formatSignedMoney(botPnl)} on ${trades.length} trade${trades.length === 1 ? "" : "s"}.`;
      } else {
        const result = outcomeOf({
          date: day,
          botId: bot.id,
          you,
          bot: botPnl,
        });
        const gap = formatMoney(Math.abs(you - botPnl));
        verdict.textContent =
          result === "tie"
            ? "Dead even so far."
            : result === "win"
              ? `You're ahead of the bot by ${gap}.`
              : `The bot is ahead by ${gap}.${isToday && marketOpen() ? " There's still time." : ""}`;
        verdict.className = `bot-verdict ${result === "win" ? "up" : result === "loss" ? "down" : ""}`;
      }
      const tally = weekTally(matches, bot.id, weekStartOf(Date.now()));
      element("bot-week").textContent =
        `This week against ${bot.name}: ${tally.win} won, ${tally.loss} lost${tally.tie ? `, ${tally.tie} tied` : ""}.`;
      renderTrades(trades);
      status.textContent = `${bot.name} trades the first ${Math.min(watchlist.symbols.length, MAX_STOCKS)} stocks on your watchlist with $10,000 a trade, on real 5-minute candles. Your score is your whole account's change today.`;
    } catch (error) {
      status.textContent = `Couldn't run the bot: ${(error as Error).message}. Try again in a moment.`;
    } finally {
      loading = false;
    }
  }

  return { render };
}
