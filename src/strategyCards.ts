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
  isGroupActive,
  type GroupLeg,
  groupCost,
  groupPnl,
  type LegPricer,
  type NextLeg,
  rollGroup,
  shiftStrike,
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

  async function closeAll(group: StrategyGroup) {
    const key = `close:${group.id}`;
    if (armed !== key) {
      armed = key;
      message = null;
      render(true);
      setTimeout(() => {
        if (armed === key) {
          armed = null;
          render(true);
        }
      }, 4000);
      return;
    }
    armed = null;
    busy = true;
    message = { groupId: group.id, text: "Closing every leg…", tone: "" };
    render(true);
    try {
      const chain = await fetchOptionChain(group.underlying, group.expiration);
      const cost = groupCost(group);
      const before = store.account.cash;
      const after = closeGroup(
        store.account,
        group,
        pricerFor(chain),
        Date.now(),
      );
      setAccount(after);
      // What came back on closing, less what it cost to open.
      const result = after.cash - before - cost;
      message = {
        groupId: group.id,
        text: `Closed the ${group.name.toLowerCase()} for ${formatSignedMoney(result)}. Each leg is in the Log.`,
        tone: direction(result),
      };
    } catch (error) {
      message = {
        groupId: group.id,
        text: (error as Error).message,
        tone: "error",
      };
    } finally {
      busy = false;
      render(true);
    }
  }

  // ---------- Rolling: pick an expiration and strikes, see the cost, then roll ----------

  /** The open roll form: which card, the choices, and what rolling would cost. */
  let rolling: {
    group: StrategyGroup;
    expirations: number[];
    expiration: number | null;
    /** Strike steps to move every leg: 0 keeps the strikes. */
    shift: number;
    text: string;
    tone: string;
    ready: boolean;
  } | null = null;
  const chains = new Map<string, Promise<OptionChain>>();

  /** A chain fetched once while the form is open. */
  function chainFor(symbol: string, expiration: number) {
    const key = `${symbol} ${expiration}`;
    let found = chains.get(key);
    if (!found) {
      found = fetchOptionChain(symbol, expiration);
      chains.set(key, found);
      found.catch(() => chains.delete(key));
    }
    return found;
  }

  /** Each option leg at the chosen expiration, its strike moved `shift` steps. */
  function nextLegFor(target: OptionChain, shift: number): NextLeg {
    return (leg) => {
      const side = leg.kind === "call" ? target.calls : target.puts;
      const strike = shiftStrike(
        side.map((quote) => quote.strike),
        leg.contract!.strike,
        shift,
      );
      const quote = side.find((item) => item.strike === strike);
      if (strike === null || !quote) {
        throw new Error(
          `That expiration has no ${leg.kind} that far ${shift > 0 ? "up" : "down"} from ${leg.contract!.strike}. Pick fewer steps.`,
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
    };
  }

  /** Works out the roll on a copy of the account, without saving it. */
  async function tryRoll(time: number) {
    const form = rolling!;
    const [current, target] = await Promise.all([
      chainFor(form.group.underlying, form.group.expiration),
      chainFor(form.group.underlying, form.expiration!),
    ]);
    const before = store.account.cash;
    const result = rollGroup(
      store.account,
      form.group,
      pricerFor(current),
      nextLegFor(target, form.shift),
      time,
    );
    return { result, target, net: result.account.cash - before };
  }

  async function preview() {
    if (!rolling || rolling.expiration === null) return;
    const form = rolling;
    form.text = "Pricing the roll…";
    form.tone = "";
    form.ready = false;
    render(true);
    try {
      const { result, net } = await tryRoll(Date.now());
      if (rolling !== form) return;
      const strikes = result.group.legs
        .filter((leg) => leg.contract)
        .map(
          (leg) =>
            `${leg.quantity > 0 ? "buy" : "sell"} ${leg.contract!.strike} ${leg.kind}`,
        )
        .join(", ");
      form.text = `New legs: ${strikes}. Closing the old legs and opening these, you'd ${net >= 0 ? "collect" : "pay"} ${formatMoney(Math.abs(net))} now.`;
      form.ready = true;
    } catch (error) {
      if (rolling !== form) return;
      form.text = (error as Error).message;
      form.tone = "error";
    }
    render(true);
  }

  async function openRoll(group: StrategyGroup) {
    chains.clear();
    rolling = {
      group,
      expirations: [],
      expiration: null,
      shift: 0,
      text: "Loading expirations…",
      tone: "",
      ready: false,
    };
    message = null;
    render(true);
    try {
      const current = await chainFor(group.underlying, group.expiration);
      if (rolling?.group !== group) return;
      rolling.expirations = current.expirations.filter(
        (date) => date > group.expiration,
      );
      rolling.expiration = rolling.expirations[0] ?? null;
      if (rolling.expiration === null) {
        rolling.text = "There's no later expiration to roll out to.";
        rolling.tone = "error";
        render(true);
        return;
      }
      void preview();
    } catch {
      if (rolling?.group !== group) return;
      rolling.text = "Couldn't load the option chain. Close and try again.";
      rolling.tone = "error";
      render(true);
    }
  }

  async function confirmRoll() {
    if (!rolling?.ready) return;
    const form = rolling;
    busy = true;
    form.text = "Rolling…";
    render(true);
    try {
      const time = Date.now();
      const { result, target, net } = await tryRoll(time);
      setAccount(result.account);
      recordHeldMarks(target);
      message = {
        groupId: result.group.id,
        text: `Rolled to ${formatExpiration(form.expiration!, time / 1000)}. You ${net >= 0 ? "collected" : "paid"} ${formatMoney(Math.abs(net))} for the roll.`,
        tone: "up",
      };
      rolling = null;
    } catch (error) {
      form.text = (error as Error).message;
      form.tone = "error";
      form.ready = false;
    } finally {
      busy = false;
      render(true);
    }
  }

  /** The form inside a card: expiration, strikes, what it costs, Roll and Cancel. */
  function rollForm(): HTMLElement {
    const form = rolling!;
    const box = document.createElement("div");
    box.className = "roll-form";
    const now = Date.now() / 1000;
    const pick = (
      label: string,
      options: [string, string][],
      value: string,
      onChange: (value: string) => void,
    ) => {
      const wrap = document.createElement("label");
      const select = document.createElement("select");
      select.className = "quantity-input";
      select.append(...options.map(([text, key]) => new Option(text, key)));
      select.value = value;
      select.disabled = busy || form.expirations.length === 0;
      select.addEventListener("change", () => {
        onChange(select.value);
        void preview();
      });
      wrap.append(label, select);
      return wrap;
    };
    box.append(
      pick(
        "Roll to",
        form.expirations.map((date) => [
          formatExpiration(date, now),
          String(date),
        ]),
        String(form.expiration ?? ""),
        (value) => (form.expiration = Number(value)),
      ),
      pick(
        "Strikes",
        [
          ["Same strikes", "0"],
          ["Up 1 strike", "1"],
          ["Up 2 strikes", "2"],
          ["Down 1 strike", "-1"],
          ["Down 2 strikes", "-2"],
        ],
        String(form.shift),
        (value) => (form.shift = Number(value)),
      ),
    );
    const note = document.createElement("p");
    note.className = `order-status ${form.tone}`;
    note.setAttribute("role", "status");
    note.textContent = form.text;
    const buttons = document.createElement("div");
    buttons.className = "strategy-card-actions";
    const go = document.createElement("button");
    go.type = "button";
    go.className = "primary-button";
    go.textContent = "Roll";
    go.disabled = busy || !form.ready;
    go.addEventListener("click", () => void confirmRoll());
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "ghost-button";
    cancel.textContent = "Cancel";
    cancel.disabled = busy;
    cancel.addEventListener("click", () => {
      rolling = null;
      render(true);
    });
    buttons.append(go, cancel);
    box.append(note, buttons);
    return box;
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
    control.textContent = waiting ? "Click again to close all legs" : label;
    if (waiting) control.classList.add("armed");
    control.disabled = busy;
    control.addEventListener("click", () =>
      action === "close" ? void closeAll(group) : void openRoll(group),
    );
    return control;
  }

  /**
   * Draws the cards. While a roll form is open, price ticks don't redraw
   * (that would close an open menu); the form's own steps pass `force`.
   */
  function render(force = false) {
    if (rolling && !force) return;
    // A roll form for a strategy that has since closed goes away.
    if (rolling && !isGroupActive(store.account, rolling.group)) {
      rolling = null;
    }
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
        const isRolling = rolling?.group.id === group.id;
        if (group.legs.some((leg) => leg.kind !== "stock") && !isRolling) {
          actions.append(button(group, "roll", "Roll out…"));
        }
        card.append(head, legs, opened, actions);
        if (isRolling) card.append(rollForm());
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
