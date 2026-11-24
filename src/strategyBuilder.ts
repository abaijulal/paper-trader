import { yearsUntil } from "../server/optionDates";
import { chanceDetail, chanceOfProfit, chanceText } from "./chanceOfProfit";
import { cell, element } from "./dom";
import { formatMoney, formatSignedMoney } from "./format";
import type { OptionChain, OptionQuote } from "./marketApi";
import {
  buildLegs,
  type CustomLeg,
  customProblem,
  customStrategy,
  defaultStrikes,
  MAX_CUSTOM_LEGS,
  nextCustomLeg,
  type Leg,
  netCost,
  STRATEGIES,
  type Strategy,
  strategyById,
  strategyPnl,
  strikeProblem,
  summarize,
} from "./optionStrategies";
import { atmImpliedVolatility } from "./ivRank";
import { drawProfitCurve } from "./payoffChart";
import {
  type Account,
  CONTRACT_SIZE,
  contractLabel,
  optionCollateral,
  placeMarketOrder,
  placeOptionOrder,
} from "./portfolio";
import { setAccount, store } from "./store";
import { addGroup, type GroupLeg } from "./strategyGroups";

const CURVE_POINTS = 80;

/** Buy at the ask and sell at the bid, like the single-option ticket. */
function legPrice(quote: OptionQuote, side: Leg["side"]): number {
  const quoted = side === "buy" ? quote.ask : quote.bid;
  return quoted > 0 ? quoted : quote.last;
}

const legName = (leg: Leg) =>
  leg.kind === "stock"
    ? "Buy 100 shares"
    : `${leg.side === "buy" ? "Buy" : "Sell"} ${leg.kind}`;

/** The Strategy builder view on the Options page: combine legs and see the payoff. */
export function createStrategyBuilder() {
  let chain: OptionChain | null = null;
  let strategy: Strategy = STRATEGIES[0];
  let strikes: number[] = [];
  /** The symbol the strikes were picked for; a new symbol starts over. */
  let strikesFor = "";
  let chartKey = "";
  /** What the strike pickers were last drawn for. */
  let drawnPickers = "";
  /** The legs of the Custom choice, kept while switching to other strategies and back. */
  let customLegs: CustomLeg[] = [];
  const isCustom = () => strategy.id === "custom";

  const select = element<HTMLSelectElement>("strategy-select");
  select.append(
    ...STRATEGIES.map((item) => new Option(item.name, item.id)),
    new Option("Custom (build your own)", "custom"),
  );
  const contractsInput = element<HTMLInputElement>("strategy-contracts");
  const status = element("strategy-status");

  const contracts = () => Number(contractsInput.value);

  function chainStrikes(): number[] {
    if (!chain) return [];
    return [
      ...new Set([...chain.calls, ...chain.puts].map((q) => q.strike)),
    ].sort((a, b) => a - b);
  }

  function quoteFor(type: "call" | "put", strike: number) {
    return (type === "call" ? chain?.calls : chain?.puts)?.find(
      (quote) => quote.strike === strike,
    );
  }

  /** The chain strike nearest `price`. */
  function nearestStrike(price: number): number {
    return chainStrikes().reduce((best, strike) =>
      Math.abs(strike - price) < Math.abs(best - price) ? strike : best,
    );
  }

  /** Points `strategy` and `strikes` at the custom legs after an edit. */
  function useCustomLegs() {
    strategy = customStrategy(customLegs);
    strikes = customLegs.map((leg) => leg.strike);
  }

  function resetStrikes() {
    if (!chain) return;
    strikesFor = chain.symbol;
    if (isCustom()) {
      const all = chainStrikes();
      // Start with one call bought at the money; keep legs whose strike still exists.
      customLegs =
        customLegs.length === 0
          ? [
              {
                side: "buy",
                kind: "call",
                strike: nearestStrike(chain.underlyingPrice),
              },
            ]
          : customLegs.map((leg) =>
              all.includes(leg.strike)
                ? leg
                : { ...leg, strike: nearestStrike(leg.strike) },
            );
      useCustomLegs();
      return;
    }
    strikes = defaultStrikes(strategy, chainStrikes(), chain.underlyingPrice);
  }

  /** One row per custom leg (buy or sell, call or put, strike, remove), then Add leg. */
  function renderCustomEditor() {
    const all = chainStrikes();
    const choose = (
      label: string,
      options: [string, string][],
      value: string,
      onChange: (value: string) => void,
    ) => {
      const picker = document.createElement("select");
      picker.setAttribute("aria-label", label);
      picker.append(...options.map(([text, key]) => new Option(text, key)));
      picker.value = value;
      picker.addEventListener("change", () => {
        onChange(picker.value);
        useCustomLegs();
        status.textContent = "";
        render();
      });
      return picker;
    };
    const rows = customLegs.map((leg, index) => {
      const row = document.createElement("span");
      row.className = "custom-leg";
      const name = document.createElement("span");
      name.className = "muted";
      name.textContent = `Leg ${index + 1}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove leg ${index + 1}`);
      remove.disabled = customLegs.length === 1;
      remove.addEventListener("click", () => {
        customLegs = customLegs.filter((_, at) => at !== index);
        useCustomLegs();
        render();
      });
      row.append(
        name,
        choose(
          `Leg ${index + 1}: buy or sell`,
          [
            ["Buy", "buy"],
            ["Sell", "sell"],
          ],
          leg.side,
          (value) => (leg.side = value as CustomLeg["side"]),
        ),
        choose(
          `Leg ${index + 1}: call or put`,
          [
            ["Call", "call"],
            ["Put", "put"],
          ],
          leg.kind,
          (value) => (leg.kind = value as CustomLeg["kind"]),
        ),
        choose(
          `Leg ${index + 1}: strike`,
          all.map((strike) => [strike.toFixed(2), String(strike)]),
          String(leg.strike),
          (value) => (leg.strike = Number(value)),
        ),
        remove,
      );
      return row;
    });
    const add = document.createElement("button");
    add.type = "button";
    add.className = "ghost-button";
    add.textContent = "+ Add leg";
    add.hidden = customLegs.length >= MAX_CUSTOM_LEGS;
    add.addEventListener("click", () => {
      customLegs = [...customLegs, nextCustomLeg(customLegs, all)];
      useCustomLegs();
      render();
    });
    const container = element("strategy-strikes");
    container.classList.add("custom-legs");
    container.replaceChildren(...rows, add);
  }

  function renderPickers() {
    const all = chainStrikes();
    element("strategy-strikes").classList.remove("custom-legs");
    element("strategy-strikes").replaceChildren(
      ...strategy.slots.map((name, slot) => {
        const label = document.createElement("label");
        const picker = document.createElement("select");
        picker.append(
          ...all.map((strike) => new Option(strike.toFixed(2), String(strike))),
        );
        picker.value = String(strikes[slot]);
        picker.addEventListener("change", () => {
          strikes[slot] = Number(picker.value);
          status.textContent = "";
          render();
        });
        label.append(name, picker);
        return label;
      }),
    );
  }

  function stat(name: string, value: string, className = "") {
    const term = document.createElement("dt");
    term.textContent = name;
    const detail = document.createElement("dd");
    detail.textContent = value;
    if (className) detail.className = className;
    return [term, detail];
  }

  /** Builds the legs, or explains why it can't. */
  function currentLegs(): { legs: Leg[] } | { problem: string } {
    if (!chain) return { problem: "Loading the option chain…" };
    const problem = isCustom()
      ? customProblem(customLegs)
      : strikeProblem(strategy, strikes);
    if (problem) return { problem };
    for (const recipe of strategy.legs) {
      if (recipe.kind === "stock") continue;
      const strike = strikes[recipe.slot ?? 0];
      const quote = quoteFor(recipe.kind, strike);
      if (!quote || legPrice(quote, recipe.side) <= 0) {
        return { problem: `No ${recipe.kind} price at ${strike.toFixed(2)}.` };
      }
    }
    if (!(contracts() >= 1) || !Number.isInteger(contracts())) {
      return { problem: "Contracts must be a whole number, 1 or more." };
    }
    return {
      legs: buildLegs(strategy, strikes, chain.underlyingPrice, (k, side, s) =>
        legPrice(quoteFor(k, s)!, side),
      ),
    };
  }

  function render() {
    if (!chain) return;
    if (strikesFor !== chain.symbol) resetStrikes();
    const all = chainStrikes();
    // A new expiration may not list a chosen strike; start over then.
    if (strikes.some((strike) => !all.includes(strike))) resetStrikes();
    // Price refreshes come every few seconds; rebuilding the pickers then
    // would close a dropdown someone has open, so redraw only on a change.
    const pickersKey = JSON.stringify([strategy.id, customLegs, strikes, all]);
    if (pickersKey !== drawnPickers) {
      drawnPickers = pickersKey;
      if (isCustom()) renderCustomEditor();
      else renderPickers();
    }
    element("strategy-bet").textContent = isCustom()
      ? "Build your own: up to 4 legs, any mix of buying and selling calls and puts at this expiration. The chart shows how it pays."
      : `Bets on: ${strategy.bet}`;

    const place = element<HTMLButtonElement>("strategy-place");
    const note = element("strategy-place-note");

    const built = currentLegs();
    const figure = element("strategy-chart").closest("figure") as HTMLElement;
    if ("problem" in built) {
      element("strategy-legs").replaceChildren();
      element("strategy-stats").replaceChildren(
        ...stat("Problem", built.problem, "down"),
      );
      figure.hidden = true;
      place.disabled = true;
      note.textContent = "";
      return;
    }
    const { legs } = built;
    const quantity = contracts();
    figure.hidden = false;
    // A dry run on the current account says what placing it would set aside,
    // or why it can't be placed.
    try {
      const after = fillLegs(store.account, Date.now()).account;
      const collateral =
        optionCollateral(after) - optionCollateral(store.account);
      const sells = legs.some((leg) => leg.side === "sell");
      note.textContent = !sells
        ? "Buys every leg at the ask."
        : collateral > 0
          ? `Buys at the ask and sells at the bid. Sets aside ${formatMoney(collateral)} of cash as collateral until the sold legs close or expire.`
          : "Buys at the ask and sells at the bid. What you buy covers the sold leg, so no cash is set aside.";
      place.disabled = false;
    } catch (error) {
      note.textContent = (error as Error).message;
      place.disabled = true;
    }

    element("strategy-legs").replaceChildren(
      ...legs.map((leg) => {
        const row = document.createElement("tr");
        row.append(
          cell(legName(leg), leg.side === "buy" ? "up" : "down"),
          cell(leg.kind === "stock" ? "—" : formatMoney(leg.strike)),
          cell(formatMoney(leg.price)),
        );
        return row;
      }),
    );

    const cost = netCost(legs, quantity);
    const summary = summarize(legs, quantity);
    element("strategy-stats").replaceChildren(
      ...stat(
        cost >= 0 ? "You pay" : "You collect",
        formatMoney(Math.abs(cost)),
      ),
      ...stat(
        "Max profit",
        summary.maxProfit === null
          ? "No limit"
          : formatSignedMoney(summary.maxProfit),
        "up",
      ),
      ...stat(
        "Max loss",
        summary.maxLoss === null
          ? "No limit"
          : formatSignedMoney(summary.maxLoss),
        "down",
      ),
      ...stat(
        summary.breakevens.length === 1 ? "Breakeven" : "Breakevens",
        summary.breakevens.map(formatMoney).join(" and ") || "None",
      ),
      ...chanceStat(legs),
    );
    drawChart(legs, quantity, summary.breakevens);
  }

  /** The chance of ending with a profit, from the at-the-money IV; nothing without one. */
  function chanceStat(legs: Leg[]): HTMLElement[] {
    const volatility = chain ? atmImpliedVolatility(chain) : null;
    const chance =
      chain && volatility
        ? chanceOfProfit(
            legs,
            chain.underlyingPrice,
            volatility,
            yearsUntil(chain.expiration, Date.now() / 1000),
          )
        : null;
    if (chance === null || !volatility) return [];
    const [label, value] = stat("Chance of profit", chanceText(chance));
    label.title = value.title = chanceDetail(volatility);
    return [label, value];
  }

  /** Redraws only when the picture would change, so hovering isn't interrupted. */
  function drawChart(legs: Leg[], quantity: number, breakevens: number[]) {
    const spot = chain!.underlyingPrice;
    const key = JSON.stringify([legs, quantity, spot.toFixed(1)]);
    if (key === chartKey) return;
    chartKey = key;
    const anchors = [
      spot,
      ...legs.filter((leg) => leg.kind !== "stock").map((leg) => leg.strike),
      ...breakevens,
    ];
    // Centre on today's price, wide enough to show every strike and breakeven.
    const reach = Math.max(
      spot * 0.005,
      ...anchors.map((price) => Math.abs(price - spot) * 1.6),
    );
    const low = Math.max(0, spot - reach);
    const high = spot + reach;
    const curve = Array.from({ length: CURVE_POINTS }, (_, index) => {
      const price = low + ((high - low) * index) / (CURVE_POINTS - 1);
      return {
        price,
        atExpiration: strategyPnl(legs, quantity, price),
        today: null,
      };
    });
    drawProfitCurve(element("strategy-chart"), element("strategy-readout"), {
      curve,
      markers: [
        [spot, "#2962ff", "Now"],
        ...breakevens.map(
          (price) =>
            [price, "#f0b90b", "Breakeven"] as [number, string, string],
        ),
      ],
      label: `${strategy.name} profit or loss at expiration.`,
      summary: "Hover the chart to see the result at any stock price.",
    });
  }

  /**
   * Fills every leg on `account` and returns the result without saving it.
   * Shares and bought options go first, so each sold leg finds its cover.
   */
  function fillLegs(
    account: Account,
    time: number,
  ): { account: Account; names: string[] } {
    const underlying = chain!.symbol;
    const names: string[] = [];
    const ordered = [...strategy.legs].sort(
      (a, b) => Number(a.side === "sell") - Number(b.side === "sell"),
    );
    for (const recipe of ordered) {
      if (recipe.kind === "stock") {
        const shares = contracts() * CONTRACT_SIZE;
        names.push(`${shares} ${underlying} shares`);
        account = placeMarketOrder(
          account,
          { symbol: underlying, side: recipe.side, quantity: shares },
          chain!.underlyingPrice,
          time,
        );
        continue;
      }
      const quote = quoteFor(recipe.kind, strikes[recipe.slot ?? 0])!;
      names.push(
        `${recipe.side === "buy" ? "bought" : "sold"} ${contractLabel(underlying, quote)}`,
      );
      account = placeOptionOrder(
        account,
        {
          underlying,
          contract: {
            contractSymbol: quote.contractSymbol,
            type: quote.type,
            strike: quote.strike,
            expiration: quote.expiration,
          },
          side: recipe.side,
          quantity: contracts(),
        },
        legPrice(quote, recipe.side),
        time,
      );
    }
    return { account, names };
  }

  /** The legs as the account now holds them, for the strategy card. */
  function groupLegs(): GroupLeg[] {
    return strategy.legs.map((recipe) => {
      const sign = recipe.side === "buy" ? 1 : -1;
      if (recipe.kind === "stock") {
        return {
          kind: "stock",
          quantity: sign * contracts() * CONTRACT_SIZE,
          price: chain!.underlyingPrice,
        };
      }
      const quote = quoteFor(recipe.kind, strikes[recipe.slot ?? 0])!;
      return {
        kind: recipe.kind,
        contract: {
          contractSymbol: quote.contractSymbol,
          type: quote.type,
          strike: quote.strike,
          expiration: quote.expiration,
        },
        quantity: sign * contracts(),
        price: legPrice(quote, recipe.side),
      };
    });
  }

  function placeStrategy() {
    const built = currentLegs();
    if (!chain || "problem" in built) return;
    try {
      // Every leg filled, so save them together, as one strategy.
      const time = Date.now();
      const { account, names } = fillLegs(store.account, time);
      setAccount(
        addGroup(account, {
          id: `s${time}`,
          name: strategy.name,
          underlying: chain.symbol,
          expiration: chain.expiration,
          legs: groupLegs(),
          openedAt: time,
        }),
      );
      const cost = netCost(built.legs, contracts());
      status.textContent = `Placed ${strategy.name.toLowerCase()}: ${names.join(", ")}. You ${cost >= 0 ? "paid" : "collected"} ${formatMoney(Math.abs(cost))}. It's under Your options.`;
      status.className = "order-status up";
      render();
    } catch (error) {
      status.textContent = (error as Error).message;
      status.className = "order-status error";
    }
  }

  select.addEventListener("change", () => {
    strategy =
      select.value === "custom"
        ? customStrategy(customLegs)
        : strategyById(select.value);
    status.textContent = "";
    resetStrikes();
    render();
  });
  contractsInput.addEventListener("input", render);
  element("strategy-place").addEventListener("click", placeStrategy);

  return {
    /** Takes the latest chain (new prices, expiration, or symbol). */
    update(next: OptionChain) {
      chain = next;
    },
    render,
  };
}
