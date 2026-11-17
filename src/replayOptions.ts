import { optionPrice, RISK_FREE_RATE } from "../server/blackScholes";
import type { Candle } from "./marketApi";
import {
  equity,
  type OptionContract,
  placeOptionOrder,
  type Side,
  STARTING_CASH,
} from "./portfolio";
import { candleDate, currentCandle, type ReplaySession } from "./replay";

const SECONDS_PER_YEAR = 365 * 24 * 3600;
const TRADING_DAYS = 252;
/** The market closes at 4:00 PM New York; candle times are exchange-local. */
const CLOSE_HOUR = 16;
/** Strikes offered on each side of the one nearest the price. */
const STRIKES_EACH_SIDE = 3;

/**
 * Past option prices aren't available, so replay options are estimates: priced
 * with the Black-Scholes formula from the replayed stock price, the time left
 * until that week's Friday close, and how much the stock had been moving.
 */

/** The gap between listed strikes for a stock at `price`. */
export function strikeStep(price: number): number {
  if (price < 25) return 0.5;
  if (price < 100) return 1;
  if (price < 250) return 2.5;
  return 5;
}

/** Seconds since 1970 (exchange-local) of midnight on the Friday of `date`'s week. */
export function fridayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`);
  // Sunday is 0 and Saturday 6; a weekend day rolls to the next Friday.
  const ahead = (5 - day.getUTCDay() + 7) % 7;
  return day.getTime() / 1000 + ahead * 86_400;
}

/**
 * How much the stock had been moving, as a yearly volatility, from the candles
 * before the replayed day (so it can't peek at the day itself). Kept between
 * 10% and 150%; 30% when there's too little history to tell.
 */
export function replayVolatility(session: ReplaySession): number {
  const before = session.candles.slice(0, session.startIndex);
  const returns: number[] = [];
  for (let index = 1; index < before.length; index++) {
    // Skip the jump between one day's close and the next day's open.
    if (candleDate(before[index]) !== candleDate(before[index - 1])) continue;
    returns.push(Math.log(before[index].close / before[index - 1].close));
  }
  if (returns.length < 20) return 0.3;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance =
    returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
    (returns.length - 1);
  // The replayed day is whole, so its candle count is the candles in a day.
  const perDay = session.candles.length - session.startIndex;
  const yearly = Math.sqrt(variance * perDay * TRADING_DAYS);
  return Math.min(1.5, Math.max(0.1, yearly));
}

/** The contract for a type and strike, expiring the Friday of the replayed week. */
export function replayContract(
  session: ReplaySession,
  type: OptionContract["type"],
  strike: number,
): OptionContract {
  const expiration = fridayOf(session.date);
  const day = new Date(expiration * 1000)
    .toISOString()
    .slice(2, 10)
    .replace(/-/g, "");
  const strikeCode = String(Math.round(strike * 1000)).padStart(8, "0");
  return {
    contractSymbol: `${session.symbol}${day}${type === "call" ? "C" : "P"}${strikeCode}`,
    type,
    strike,
    expiration,
  };
}

/** The strikes on offer: the one nearest the opening price and a few either side. */
export function replayStrikes(session: ReplaySession): number[] {
  const step = strikeStep(session.candles[session.startIndex].open);
  const middle =
    Math.round(session.candles[session.startIndex].open / step) * step;
  const strikes: number[] = [];
  for (let offset = -STRIKES_EACH_SIDE; offset <= STRIKES_EACH_SIDE; offset++) {
    const strike = middle + offset * step;
    if (strike > 0) strikes.push(Math.round(strike * 100) / 100);
  }
  return strikes;
}

/** The estimated premium per share of a contract at a candle's close, to the cent. */
export function replayPremium(
  contract: OptionContract,
  candle: Candle,
  volatility: number,
): number {
  const closeTime = contract.expiration + CLOSE_HOUR * 3600;
  const years = Math.max(0, closeTime - candle.time) / SECONDS_PER_YEAR;
  const price = optionPrice({
    type: contract.type,
    spot: candle.close,
    strike: contract.strike,
    years,
    volatility,
    rate: RISK_FREE_RATE,
  });
  return Math.round(price * 100) / 100;
}

/** The stock price plus the estimated mark of every option held, for valuing the practice account. */
export function replayPrices(session: ReplaySession): Record<string, number> {
  const candle = currentCandle(session);
  const volatility = replayVolatility(session);
  const prices: Record<string, number> = { [session.symbol]: candle.close };
  for (const option of Object.values(session.account.options)) {
    prices[option.contractSymbol] = replayPremium(option, candle, volatility);
  }
  return prices;
}

/** The practice account's value, counting options at their estimated marks. */
export function replayEquity(session: ReplaySession): number {
  return equity(session.account, replayPrices(session));
}

/** The practice profit or loss so far, options included. */
export const replayPnl = (session: ReplaySession) =>
  replayEquity(session) - STARTING_CASH;

/** Buys or sells contracts at the current candle's estimated premium. */
export function replayOptionTrade(
  session: ReplaySession,
  contract: OptionContract,
  side: Side,
  quantity: number,
): ReplaySession {
  const candle = currentCandle(session);
  const premium = replayPremium(contract, candle, replayVolatility(session));
  if (!(premium > 0)) {
    throw new Error(
      "That option is worth $0.00 right now. Pick a strike nearer the price.",
    );
  }
  return {
    ...session,
    account: placeOptionOrder(
      session.account,
      { underlying: session.symbol, contract, side, quantity },
      premium,
      candle.time * 1000,
    ),
  };
}
