import { CONTRACT_SIZE } from "./portfolio";

/** One piece of a strategy: an option (or, for a covered call, 100 shares per contract). */
export interface Leg {
  kind: "call" | "put" | "stock";
  side: "buy" | "sell";
  /** The option's strike; 0 for stock. */
  strike: number;
  /** Premium per share for an option, or the share price for stock. */
  price: number;
}

/** A leg in a strategy's recipe: which strike slot it uses. Stock uses no slot. */
interface LegRecipe {
  kind: Leg["kind"];
  side: Leg["side"];
  slot?: number;
}

export interface Strategy {
  id: string;
  name: string;
  /** What the trade is betting on, in plain words. */
  bet: string;
  /** Names of the strike pickers, lowest strike first. */
  slots: string[];
  legs: LegRecipe[];
  /**
   * Default strikes as steps from the strike nearest today's price
   * (0 = at the money, 1 = one strike higher), one per slot.
   */
  defaults: number[];
}

export const STRATEGIES: Strategy[] = [
  {
    id: "straddle",
    name: "Straddle",
    bet: "A big move either way. You lose if the stock sits still.",
    slots: ["Strike"],
    legs: [
      { kind: "call", side: "buy", slot: 0 },
      { kind: "put", side: "buy", slot: 0 },
    ],
    defaults: [0],
  },
  {
    id: "strangle",
    name: "Strangle",
    bet: "A very big move either way. Cheaper than a straddle, but the stock must move further.",
    slots: ["Put strike", "Call strike"],
    legs: [
      { kind: "put", side: "buy", slot: 0 },
      { kind: "call", side: "buy", slot: 1 },
    ],
    defaults: [-2, 2],
  },
  {
    id: "bull-call",
    name: "Bull call spread",
    bet: "The stock rises to the higher strike. Selling the higher call makes it cheaper but caps the gain.",
    slots: ["Buy call at", "Sell call at"],
    legs: [
      { kind: "call", side: "buy", slot: 0 },
      { kind: "call", side: "sell", slot: 1 },
    ],
    defaults: [0, 2],
  },
  {
    id: "bear-put",
    name: "Bear put spread",
    bet: "The stock falls to the lower strike. Selling the lower put makes it cheaper but caps the gain.",
    slots: ["Sell put at", "Buy put at"],
    legs: [
      { kind: "put", side: "sell", slot: 0 },
      { kind: "put", side: "buy", slot: 1 },
    ],
    defaults: [-2, 0],
  },
  {
    id: "covered-call",
    name: "Covered call",
    bet: "The stock stays flat or rises a little. You own the shares and get paid for giving up gains above the strike.",
    slots: ["Sell call at"],
    legs: [
      { kind: "stock", side: "buy" },
      { kind: "call", side: "sell", slot: 0 },
    ],
    defaults: [2],
  },
  {
    id: "iron-condor",
    name: "Iron condor",
    bet: "The stock stays between the two middle strikes. You collect money up front; the outer strikes cap the loss.",
    slots: ["Buy put at", "Sell put at", "Sell call at", "Buy call at"],
    legs: [
      { kind: "put", side: "buy", slot: 0 },
      { kind: "put", side: "sell", slot: 1 },
      { kind: "call", side: "sell", slot: 2 },
      { kind: "call", side: "buy", slot: 3 },
    ],
    defaults: [-4, -2, 2, 4],
  },
];

/** One leg of a strategy the trader puts together themselves. */
export interface CustomLeg {
  side: "buy" | "sell";
  kind: "call" | "put";
  strike: number;
}

export const MAX_CUSTOM_LEGS = 4;

/** A strategy made from custom legs, so it prices, charts, and places like the ready-made ones. */
export function customStrategy(legs: CustomLeg[]): Strategy {
  return {
    id: "custom",
    name: "Custom strategy",
    bet: "Whatever you build. The chart shows how it pays at expiration.",
    slots: legs.map((_, index) => `Leg ${index + 1}`),
    legs: legs.map((leg, index) => ({
      kind: leg.kind,
      side: leg.side,
      slot: index,
    })),
    defaults: legs.map(() => 0),
  };
}

/** Why these custom legs can't be placed, or null if they can. */
export function customProblem(legs: CustomLeg[]): string | null {
  if (legs.length === 0) return "Add at least one leg.";
  if (legs.length > MAX_CUSTOM_LEGS) {
    return `Use ${MAX_CUSTOM_LEGS} legs or fewer.`;
  }
  const seen = new Set<string>();
  for (const leg of legs) {
    const key = `${leg.kind} ${leg.strike}`;
    if (seen.has(key)) {
      return `Two legs use the ${leg.strike} ${leg.kind}. Pick another strike or remove one.`;
    }
    seen.add(key);
  }
  return null;
}

/** A sensible next leg: the other side of the last one, one strike further out. */
export function nextCustomLeg(legs: CustomLeg[], strikes: number[]): CustomLeg {
  const sorted = [...strikes].sort((a, b) => a - b);
  const last = legs[legs.length - 1];
  if (!last) return { side: "buy", kind: "call", strike: sorted[0] };
  const index = sorted.indexOf(last.strike);
  const up = sorted[Math.min(sorted.length - 1, index + 1)];
  const down = sorted[Math.max(0, index - 1)];
  const taken = (strike: number) =>
    legs.some((leg) => leg.kind === last.kind && leg.strike === strike);
  // Calls usually step up and puts step down; take whichever is free.
  const preferred = last.kind === "call" ? [up, down] : [down, up];
  const strike =
    preferred.find((candidate) => !taken(candidate)) ??
    sorted.find((candidate) => !taken(candidate)) ??
    last.strike;
  return {
    side: last.side === "buy" ? "sell" : "buy",
    kind: last.kind,
    strike,
  };
}

export function strategyById(id: string): Strategy {
  return STRATEGIES.find((strategy) => strategy.id === id) ?? STRATEGIES[0];
}

/** Starting strikes near today's price, one per slot, from the chain's strikes. */
export function defaultStrikes(
  strategy: Strategy,
  strikes: number[],
  spot: number,
): number[] {
  const sorted = [...new Set(strikes)].sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  let atMoney = 0;
  sorted.forEach((strike, index) => {
    if (Math.abs(strike - spot) < Math.abs(sorted[atMoney] - spot)) {
      atMoney = index;
    }
  });
  // Keep the strikes in order and apart, even near the ends of the chain.
  const last = sorted.length - 1;
  const count = strategy.defaults.length;
  const indexes = strategy.defaults.map((step) => atMoney + step);
  indexes[0] = Math.max(0, indexes[0]);
  for (let i = 1; i < count; i++) {
    indexes[i] = Math.max(indexes[i], indexes[i - 1] + 1);
  }
  for (let i = count - 1; i >= 0; i--) {
    indexes[i] = Math.min(indexes[i], last - (count - 1 - i));
    if (i < count - 1) indexes[i] = Math.min(indexes[i], indexes[i + 1] - 1);
  }
  return indexes.map((index) => sorted[Math.max(0, index)]);
}

/** Why these strikes don't make this strategy, or null if they do. */
export function strikeProblem(
  strategy: Strategy,
  strikes: number[],
): string | null {
  if (strikes.length !== strategy.slots.length) return "Pick every strike.";
  for (let index = 1; index < strikes.length; index++) {
    if (!(strikes[index] > strikes[index - 1])) {
      return `"${strategy.slots[index]}" must be above "${strategy.slots[index - 1]}".`;
    }
  }
  return null;
}

/** The legs with their strikes, priced by `priceOf` (stock legs get the share price). */
export function buildLegs(
  strategy: Strategy,
  strikes: number[],
  spot: number,
  priceOf: (kind: "call" | "put", side: Leg["side"], strike: number) => number,
): Leg[] {
  return strategy.legs.map((recipe) => {
    if (recipe.kind === "stock") {
      return { kind: "stock", side: recipe.side, strike: 0, price: spot };
    }
    const strike = strikes[recipe.slot ?? 0];
    return {
      kind: recipe.kind,
      side: recipe.side,
      strike,
      price: priceOf(recipe.kind, recipe.side, strike),
    };
  });
}

const sign = (leg: Leg) => (leg.side === "buy" ? 1 : -1);

function valueAt(leg: Leg, price: number): number {
  if (leg.kind === "stock") return price;
  return leg.kind === "call"
    ? Math.max(0, price - leg.strike)
    : Math.max(0, leg.strike - price);
}

/** Profit or loss at expiration if the stock finishes at `price`. */
export function strategyPnl(legs: Leg[], contracts: number, price: number) {
  const shares = contracts * CONTRACT_SIZE;
  return legs.reduce(
    (sum, leg) => sum + sign(leg) * (valueAt(leg, price) - leg.price) * shares,
    0,
  );
}

/** Money paid up front (positive) or collected (negative). */
export function netCost(legs: Leg[], contracts: number): number {
  return legs.reduce(
    (sum, leg) => sum + sign(leg) * leg.price * contracts * CONTRACT_SIZE,
    0,
  );
}

export interface StrategySummary {
  /** null when the gain has no limit. */
  maxProfit: number | null;
  /** The worst outcome as a negative number; null when the loss has no limit. */
  maxLoss: number | null;
  breakevens: number[];
}

/**
 * Max profit, max loss, and breakevens. The payoff is a straight line between
 * strikes, so checking $0, each strike, and the slope past the last strike is enough.
 */
export function summarize(legs: Leg[], contracts: number): StrategySummary {
  const strikes = [
    ...new Set(legs.filter((leg) => leg.kind !== "stock").map((l) => l.strike)),
  ].sort((a, b) => a - b);
  const points = [0, ...strikes];
  const values = points.map((price) => strategyPnl(legs, contracts, price));
  // Above the highest strike, only calls and stock still change in value.
  const finalSlope = legs.reduce(
    (sum, leg) => sum + (leg.kind === "put" ? 0 : sign(leg)),
    0,
  );

  const breakevens: number[] = [];
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [values[index - 1], values[index]];
    if (a === 0 && index === 1) breakevens.push(points[0]);
    if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) {
      const share = a / (a - b);
      breakevens.push(
        points[index - 1] + share * (points[index] - points[index - 1]),
      );
    }
  }
  const last = values[values.length - 1];
  if (finalSlope !== 0 && Math.sign(last) === -Math.sign(finalSlope)) {
    const shares = contracts * CONTRACT_SIZE;
    breakevens.push(points[points.length - 1] - last / (finalSlope * shares));
  }

  return {
    maxProfit: finalSlope > 0 ? null : Math.max(...values),
    maxLoss: finalSlope < 0 ? null : Math.min(...values),
    breakevens: breakevens.map((price) => Math.round(price * 100) / 100),
  };
}
