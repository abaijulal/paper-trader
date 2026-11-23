import {
  type Account,
  CONTRACT_SIZE,
  type OptionContract,
  placeMarketOrder,
  placeOptionOrder,
  type Side,
} from "./portfolio";

/** One piece of a placed strategy: an option contract, or shares for a covered call. */
export interface GroupLeg {
  kind: "call" | "put" | "stock";
  /** The option's contract; absent for stock. */
  contract?: OptionContract;
  /** Contracts (or shares for stock): positive when bought, negative when sold. */
  quantity: number;
  /** The price filled at: premium per share for an option, the share price for stock. */
  price: number;
}

/** Legs placed together from the Strategy builder, shown and closed as one. */
export interface StrategyGroup {
  id: string;
  /** "Iron condor", "Bull call spread", ... */
  name: string;
  underlying: string;
  /** Seconds since 1970, the option legs' expiration. */
  expiration: number;
  legs: GroupLeg[];
  /** Milliseconds since 1970. */
  openedAt: number;
}

const multiplier = (leg: GroupLeg) =>
  leg.kind === "stock" ? 1 : CONTRACT_SIZE;
const legKey = (leg: GroupLeg, underlying: string) =>
  leg.contract?.contractSymbol ?? underlying;

/** How much of a leg's contract (or stock) the account holds, signed. */
function heldQuantity(account: Account, group: StrategyGroup, leg: GroupLeg) {
  return leg.kind === "stock"
    ? (account.positions[group.underlying]?.quantity ?? 0)
    : (account.options[leg.contract!.contractSymbol]?.quantity ?? 0);
}

/**
 * Whether every leg is still held in full, on the same side. Closing a leg by
 * hand, or the options expiring, breaks the group up: its legs then show alone.
 */
export function isGroupActive(account: Account, group: StrategyGroup): boolean {
  return group.legs.every((leg) => {
    const held = heldQuantity(account, group, leg);
    return (
      Math.sign(held) === Math.sign(leg.quantity) &&
      Math.abs(held) >= Math.abs(leg.quantity)
    );
  });
}

/** The groups whose legs are all still held, oldest first. */
export function activeGroups(account: Account): StrategyGroup[] {
  return account.strategies.filter((group) => isGroupActive(account, group));
}

/**
 * Contracts (by contract symbol) and shares (by stock symbol) that belong to
 * active groups, signed, so the loose-position list can leave them out.
 */
export function groupedQuantities(account: Account): Record<string, number> {
  const grouped: Record<string, number> = {};
  for (const group of activeGroups(account)) {
    for (const leg of group.legs) {
      const key = legKey(leg, group.underlying);
      grouped[key] = (grouped[key] ?? 0) + leg.quantity;
    }
  }
  return grouped;
}

/** Adds a newly placed group, dropping groups that have broken up meanwhile. */
export function addGroup(account: Account, group: StrategyGroup): Account {
  return {
    ...account,
    strategies: [
      ...account.strategies.filter((item) => isGroupActive(account, item)),
      group,
    ],
  };
}

/** The group's profit or loss now; a leg with no price yet counts at what it filled for. */
export function groupPnl(
  group: StrategyGroup,
  prices: Record<string, number>,
): number {
  return group.legs.reduce((sum, leg) => {
    const now = prices[legKey(leg, group.underlying)] ?? leg.price;
    return sum + (now - leg.price) * leg.quantity * multiplier(leg);
  }, 0);
}

/** Money paid to open the group (positive) or collected (negative). */
export function groupCost(group: StrategyGroup): number {
  return group.legs.reduce(
    (sum, leg) => sum + leg.price * leg.quantity * multiplier(leg),
    0,
  );
}

/** The price to trade a leg at: for an option, the ask to buy and the bid to sell. */
export type LegPricer = (leg: GroupLeg, side: Side) => number;

/** Places the order that takes one leg off: sell what was bought, buy back what was sold. */
function closeLeg(
  account: Account,
  group: StrategyGroup,
  leg: GroupLeg,
  priceOf: LegPricer,
  time: number,
): Account {
  const side: Side = leg.quantity > 0 ? "sell" : "buy";
  const quantity = Math.abs(leg.quantity);
  if (leg.kind === "stock") {
    return placeMarketOrder(
      account,
      { symbol: group.underlying, side, quantity },
      priceOf(leg, side),
      time,
    );
  }
  return placeOptionOrder(
    account,
    { underlying: group.underlying, contract: leg.contract!, side, quantity },
    priceOf(leg, side),
    time,
  );
}

/** Legs in the order to close them: sold options are bought back before the options protecting them are sold. */
const closingOrder = (legs: GroupLeg[]) =>
  [...legs].sort((a, b) => Number(a.quantity > 0) - Number(b.quantity > 0));

const without = (account: Account, group: StrategyGroup): Account => ({
  ...account,
  strategies: account.strategies.filter((item) => item.id !== group.id),
});

/** Closes every leg of a group at once. Throws (changing nothing) if any leg can't be closed. */
export function closeGroup(
  account: Account,
  group: StrategyGroup,
  priceOf: LegPricer,
  time: number,
): Account {
  if (!isGroupActive(account, group)) {
    throw new Error("Some of this strategy's legs are already closed.");
  }
  let next = account;
  for (const leg of closingOrder(group.legs)) {
    next = closeLeg(next, group, leg, priceOf, time);
  }
  return without(next, group);
}

/**
 * The strike `steps` places above (positive) or below (negative) `strike`
 * among `available`, starting from the nearest one when `strike` itself
 * isn't listed. Null when that runs off the end of the chain.
 */
export function shiftStrike(
  available: number[],
  strike: number,
  steps: number,
): number | null {
  const sorted = [...new Set(available)].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  let index = sorted.indexOf(strike);
  if (index < 0) {
    index = sorted.reduce(
      (best, value, at) =>
        Math.abs(value - strike) < Math.abs(sorted[best] - strike) ? at : best,
      0,
    );
  }
  return sorted[index + steps] ?? null;
}

/**
 * Why a roll's new strikes don't make the same strategy, or null if they do:
 * two legs of one type at different strikes must stay at different strikes
 * (a chain with wider gaps between strikes can land them on the same one).
 */
export function rollProblem(
  before: GroupLeg[],
  after: GroupLeg[],
): string | null {
  for (let i = 0; i < before.length; i++) {
    for (let j = i + 1; j < before.length; j++) {
      const [a, b] = [before[i], before[j]];
      if (a.kind === "stock" || a.kind !== b.kind) continue;
      const moved = [after[i].contract?.strike, after[j].contract?.strike];
      if (a.contract!.strike !== b.contract!.strike && moved[0] === moved[1]) {
        return `That expiration's strikes are spaced wider, so your ${a.contract!.strike} and ${b.contract!.strike} ${a.kind}s would both become the ${moved[0]} ${a.kind}. Pick another expiration or strike step.`;
      }
    }
  }
  return null;
}

/** For a roll: the same leg at the new expiration, with the price to open it at. */
export type NextLeg = (leg: GroupLeg) => {
  contract: OptionContract;
  price: number;
};

/**
 * Closes the option legs and opens the same strikes at a later expiration, all
 * at once. Shares in a covered call stay as they are. Throws (changing nothing)
 * if any leg can't be traded.
 */
export function rollGroup(
  account: Account,
  group: StrategyGroup,
  priceOf: LegPricer,
  nextLeg: NextLeg,
  time: number,
): { account: Account; group: StrategyGroup } {
  if (!isGroupActive(account, group)) {
    throw new Error("Some of this strategy's legs are already closed.");
  }
  const options = group.legs.filter((leg) => leg.kind !== "stock");
  let next = account;
  for (const leg of closingOrder(options)) {
    next = closeLeg(next, group, leg, priceOf, time);
  }
  // Bought legs first, so each sold leg finds its cover.
  const opening = [...options].sort(
    (a, b) => Number(a.quantity < 0) - Number(b.quantity < 0),
  );
  const rolled = new Map<GroupLeg, GroupLeg>();
  for (const leg of opening) {
    const { contract, price } = nextLeg(leg);
    next = placeOptionOrder(
      next,
      {
        underlying: group.underlying,
        contract,
        side: leg.quantity > 0 ? "buy" : "sell",
        quantity: Math.abs(leg.quantity),
      },
      price,
      time,
    );
    rolled.set(leg, { ...leg, contract, price });
  }
  const legs = group.legs.map((leg) => rolled.get(leg) ?? leg);
  const problem = rollProblem(group.legs, legs);
  if (problem) throw new Error(problem);
  const rolledGroup: StrategyGroup = {
    ...group,
    id: `${group.id}-r${time}`,
    expiration:
      legs.find((leg) => leg.contract)?.contract?.expiration ??
      group.expiration,
    legs,
    openedAt: time,
  };
  const after = without(next, group);
  return {
    account: { ...after, strategies: [...after.strategies, rolledGroup] },
    group: rolledGroup,
  };
}
