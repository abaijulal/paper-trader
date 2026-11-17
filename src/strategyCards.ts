import { formatExpiration } from "../server/optionDates";
import { direction, formatMoney, formatSignedMoney } from "./format";
import {
  fetchOptionChain,
  type OptionChain,
  type OptionQuote,
} from "./marketApi";
import { recordHeldMarks } from "./optionMarks";
import { type Side } from "./portfolio";
import { setAccount, store } from "./store";
import {
  activeGroups,
  closeGroup,
  type GroupLeg,
  groupCost,
  groupPnl,
  type LegPricer,
  rollGroup,
  type StrategyGroup,
} from "./strategyGroups";

/** Buy at the ask and sell at the bid, like every other option order. */
function quotePrice(quote: OptionQuote, side: Side): number {
  const quoted = side === "buy" ? quote.ask : quote.bid;
  return quoted > 0 ? quoted : quote.last;
}

function findQuote(chain: OptionChain, symbol: string) {
  return [...chain.calls, ...chain.puts].find(
    (quote) => quote.contractSymbol === symbol,
  );
}

/** Prices a group's legs from a fresh chain of their expiration. */
function pricerFor(chain: OptionChain): LegPricer {
  return (leg, side) => {
    if (leg.kind === "stock") return chain.underlyingPrice;
    const quote = findQuote(chain, leg.contract!.contractSymbol);
    if (!quote) {
      throw new Error(
        `No quote for the ${leg.contract!.strike} ${leg.kind} right now. Try again in a moment.`,
      );
    }
    return quotePrice(quote, side);
  };
}

const legText = (leg: GroupLeg) =>
  leg.kind === "stock"
    ? `${leg.quantity > 0 ? "Own" : "Short"} ${Math.abs(leg.quantity)} shares @ ${formatMoney(leg.price)}`
    : `${leg.quantity > 0 ? "Bought" : "Sold"} ${Math.abs(leg.quantity)} ${leg.contract!.strike} ${leg.kind} @ ${formatMoney(leg.price)}`;

/**
 * Strategy cards under Your options on the Options page: each strategy placed
 * from the builder, with its combined profit, Close all, and Roll out.
 */
export function createStrategyCards(
  container: HTMLElement,
  showChain: (symbol: string, expiration: number) => void,
) {
  /** The button waiting for its second click, so one stray click can't trade. */
  let armed: string | null = null;
  let busy = false;
  let message: { groupId: string; text: string; tone: string } | null = null;

  async function act(group: StrategyGroup, action: "close" | "roll") {
    const key = `${action}:${group.id}`;
    if (armed !== key) {
      armed = key;
      message = null;
      render();
      setTimeout(() => {
        if (armed === key) {
          armed = null;
          render();
        }
      }, 4000);
      return;
    }
    armed = null;
    busy = true;
    message = {
      groupId: group.id,
      text: action === "close" ? "Closing every leg…" : "Rolling out…",
      tone: "",
    };
    render();
    try {
      const chain = await fetchOptionChain(group.underlying, group.expiration);
      const priceOf = pricerFor(chain);
      const time = Date.now();
      if (action === "close") {
        const cost = groupCost(group);
        const before = store.account.cash;
        const after = closeGroup(store.account, group, priceOf, time);
        setAccount(after);
        // What came back on closing, less what it cost to open.
        const result = after.cash - before - cost;
        message = {
          groupId: group.id,
          text: `Closed the ${group.name.toLowerCase()} for ${formatSignedMoney(result)}. Each leg is in the Log.`,
          tone: direction(result),
        };
        return;
      }
      const later = chain.expirations.find((date) => date > group.expiration);
      if (later === undefined) {
        throw new Error("There's no later expiration to roll out to.");
      }
      const next = await fetchOptionChain(group.underlying, later);
      const rolled = rollGroup(
        store.account,
        group,
        priceOf,
        (leg) => {
          const quote = (leg.kind === "call" ? next.calls : next.puts).find(
            (item) => item.strike === leg.contract!.strike,
          );
          if (!quote) {
            throw new Error(
              `${formatExpiration(later, time / 1000)} has no ${leg.contract!.strike} ${leg.kind}, so this can't roll there. Close it instead.`,
            );
          }
          return {
            contract: {
              contractSymbol: quote.contractSymbol,
              type: quote.type,
              strike: quote.strike,
              expiration: quote.expiration,
            },
            price: quotePrice(quote, leg.quantity > 0 ? "buy" : "sell"),
          };
        },
        time,
      );
      setAccount(rolled.account);
      recordHeldMarks(next);
      const cost = groupCost(rolled.group);
      message = {
        groupId: rolled.group.id,
        text: `Rolled to ${formatExpiration(later, time / 1000)}. You ${cost >= 0 ? "paid" : "collected"} ${formatMoney(Math.abs(cost))} for the new legs.`,
        tone: "up",
      };
    } catch (error) {
      message = {
        groupId: group.id,
        text: (error as Error).message,
        tone: "error",
      };
    } finally {
      busy = false;
      render();
    }
  }

  function button(
    group: StrategyGroup,
    action: "close" | "roll",
    label: string,
  ): HTMLButtonElement {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "ghost-button";
    const waiting = armed === `${action}:${group.id}`;
    control.textContent = waiting
      ? action === "close"
        ? "Click again to close all legs"
        : "Click again to roll"
      : label;
    if (waiting) control.classList.add("armed");
    control.disabled = busy;
    control.addEventListener("click", () => void act(group, action));
    return control;
  }

  function render() {
    const groups = activeGroups(store.account);
    // A message for a group that just closed still shows once, on its own.
    const orphan =
      message && !groups.some((group) => group.id === message!.groupId)
        ? message
        : null;
    const now = Date.now() / 1000;
    container.replaceChildren(
      ...groups.map((group) => {
        const card = document.createElement("article");
        card.className = "strategy-card";
        const head = document.createElement("button");
        head.type = "button";
        head.className = "strategy-card-head";
        head.title = "Show this expiration's chain";
        head.addEventListener("click", () =>
          showChain(group.underlying, group.expiration),
        );
        const name = document.createElement("strong");
        name.textContent = `${group.underlying} ${group.name}`;
        const when = document.createElement("span");
        when.className = "muted";
        when.textContent = `expires ${formatExpiration(group.expiration, now)}`;
        const pnl = groupPnl(group, store.prices);
        const pnlText = document.createElement("span");
        pnlText.className = direction(pnl);
        pnlText.textContent = formatSignedMoney(pnl);
        head.append(name, when, pnlText);

        const legs = document.createElement("ul");
        legs.className = "strategy-card-legs";
        legs.append(
          ...group.legs.map((leg) => {
            const item = document.createElement("li");
            item.className = leg.quantity > 0 ? "up" : "down";
            item.textContent = legText(leg);
            return item;
          }),
        );
        const cost = groupCost(group);
        const opened = document.createElement("p");
        opened.className = "muted";
        opened.textContent = `You ${cost >= 0 ? "paid" : "collected"} ${formatMoney(Math.abs(cost))} to open it.`;

        const actions = document.createElement("div");
        actions.className = "strategy-card-actions";
        actions.append(button(group, "close", "Close all"));
        if (group.legs.some((leg) => leg.kind !== "stock")) {
          actions.append(button(group, "roll", "Roll out"));
        }
        card.append(head, legs, opened, actions);
        if (message?.groupId === group.id) {
          const status = document.createElement("p");
          status.className = `order-status ${message.tone}`;
          status.setAttribute("role", "status");
          status.textContent = message.text;
          card.append(status);
        }
        return card;
      }),
    );
    if (orphan) {
      const status = document.createElement("p");
      status.className = `order-status ${orphan.tone}`;
      status.setAttribute("role", "status");
      status.textContent = orphan.text;
      container.append(status);
    }
  }

  return { render };
}
