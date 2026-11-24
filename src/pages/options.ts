import {
  daysUntil,
  formatExpiration,
  yearsUntil,
} from "../../server/optionDates";
import { element, flashPrice, type Page, repeat } from "../dom";
import {
  direction,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from "../format";
import {
  fetchOptionChain,
  fetchQuotes,
  type OptionChain,
  type OptionQuote,
} from "../marketApi";
import {
  optionMark,
  heldGreeks,
  recordHeldMarks,
  refreshHeldOptions,
} from "../optionMarks";
import { drawPayoff } from "../payoffChart";
import {
  buyingPower,
  CONTRACT_SIZE,
  contractLabel,
  type OptionContract,
  optionCollateral,
  optionUnrealizedPnl,
  placeOptionOrder,
  type Side,
} from "../portfolio";
import { expectedMove } from "../expectedMove";
import { atmImpliedVolatility, ivRankDetail, ivRankText } from "../ivRank";
import { chanceDetail, chanceOfProfit, chanceText } from "../chanceOfProfit";
import { loadIvRank } from "../ivRankLoader";
import { greeksLine, portfolioGreeks } from "../portfolioGreeks";
import { createScenarioPanel } from "../scenarioPanel";
import { moveSentence } from "../expectedMoveLoader";
import {
  type ChainFilter,
  loadChainFilter,
  rowVisible,
  saveChainFilter,
} from "../chainFilter";
import { createStrategyBuilder } from "../strategyBuilder";
import { createStrategyCards } from "../strategyCards";
import { groupedQuantities } from "../strategyGroups";
import { onStoreChange, setAccount, setQuotes, store } from "../store";
import {
  expiresTooSoon,
  unusualActivity,
  unusualText,
} from "../unusualOptions";

const CHAIN_POLL_MS = 5000;
const HELD_POLL_MS = 15000;
const VIEW_KEY = "paper-view-v1";

export interface OptionsPage extends Page {
  /** Shows `symbol`'s option chain (nearest expiration unless one is given). */
  openSymbol(symbol: string, expiration?: number): void;
}

function savedSymbol(): string {
  try {
    return JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}").symbol ?? "AAPL";
  } catch {
    return "AAPL";
  }
}

const numberOrDash = (value: number | null) =>
  value === null ? "—" : value.toLocaleString("en-US");
const priceOrDash = (value: number) => (value > 0 ? value.toFixed(2) : "—");

export function createOptionsPage(
  showSearchError: (message: string | null) => void,
): OptionsPage {
  let symbol = "";
  let expiration: number | undefined;
  let chain: OptionChain | null = null;
  /** The contract in the order ticket; kept even if the chain moves to another expiration. */
  let selected: { underlying: string; quote: OptionQuote } | null = null;
  let viewVersion = 0;
  let visible = false;
  let scrollToMoney = false;
  let stopPolling = () => {};
  /** Which side the ticket's payoff chart and estimate describe. */
  let ticketSide: Side = "buy";

  const builder = createStrategyBuilder();
  const scenarioPanel = createScenarioPanel(element("options-scenario"));
  const strategyCards = createStrategyCards(
    element("my-strategies"),
    (next, nextExpiration) => void load(next, nextExpiration),
  );
  let view: "chain" | "builder" = "chain";
  const chainWrap = element("chain-wrap");
  const message = element("chain-message");
  /** The stock the IV rank strip describes, so it loads once per stock. */
  let ivSymbol = "";

  // ---------- Loading ----------

  async function load(nextSymbol: string, nextExpiration?: number) {
    const version = ++viewVersion;
    const changingSymbol = nextSymbol !== symbol;
    if (changingSymbol) {
      message.textContent = `Loading ${nextSymbol} options…`;
      message.hidden = false;
    }
    try {
      const next = await fetchOptionChain(nextSymbol, nextExpiration);
      if (version !== viewVersion) return;
      showSearchError(null);
      scrollToMoney = changingSymbol || next.expiration !== chain?.expiration;
      symbol = next.symbol;
      expiration = next.expiration;
      applyChain(next);
    } catch (error) {
      if (version !== viewVersion) return;
      if (changingSymbol) {
        showSearchError(`${nextSymbol}: ${(error as Error).message}`);
        message.textContent = chain
          ? ""
          : "Couldn't load options. Search for a stock with listed options, like AAPL.";
        message.hidden = chain !== null;
      }
    }
  }

  async function poll() {
    if (!symbol) return;
    const version = viewVersion;
    try {
      const [next, quotes] = await Promise.all([
        fetchOptionChain(symbol, expiration),
        fetchQuotes([symbol]),
      ]);
      if (version !== viewVersion) return;
      setQuotes(quotes);
      applyChain(next);
    } catch {
      element("market-status").textContent = "Reconnecting…";
      element("market-status").dataset.state = "warn";
    }
  }

  function applyChain(next: OptionChain) {
    const previousSpot =
      chain?.symbol === next.symbol ? chain.underlyingPrice : undefined;
    chain = next;
    // Keep the ticket's quote fresh when the selected contract is in this chain.
    if (selected) {
      const fresh = [...next.calls, ...next.puts].find(
        (quote) => quote.contractSymbol === selected?.quote.contractSymbol,
      );
      if (fresh) selected = { underlying: next.symbol, quote: fresh };
    }
    recordHeldMarks(next);
    renderHeader(previousSpot);
    if (next.symbol !== ivSymbol) void renderIvRank(next.symbol);
    renderExpirations();
    renderChain();
    renderTicket();
    builder.update(next);
    if (view === "builder") builder.render();
  }

  function showView(next: "chain" | "builder") {
    view = next;
    for (const [name, id] of [
      ["chain", "options-view-chain"],
      ["builder", "options-view-builder"],
    ] as const) {
      element(id).setAttribute("aria-pressed", String(view === name));
    }
    chainWrap.hidden = view !== "chain";
    element("options-help").hidden = view !== "chain";
    element("chain-filters").hidden = view !== "chain";
    element("unusual-strip").hidden =
      view !== "chain" ||
      (unusual.size === 0 && element("unusual-today").hidden);
    element("strategy-builder").hidden = view !== "builder";
    if (view === "builder") builder.render();
  }

  // ---------- Chain ----------

  function renderHeader(previousSpot: number | undefined) {
    if (!chain) return;
    element("options-symbol").textContent = chain.symbol;
    const spot = element("options-spot");
    spot.textContent = chain.underlyingPrice.toFixed(2);
    flashPrice(spot, previousSpot, chain.underlyingPrice);
    const quote = store.quotes[chain.symbol];
    const change = element("options-change");
    if (quote) {
      const move = (quote.price - quote.previousClose) / quote.previousClose;
      change.textContent = formatPercent(move);
      change.className = `quote-change ${direction(move)}`;
    } else {
      change.textContent = "";
    }
    // The move priced into this expiration, from its at-the-money straddle.
    const move = chain.source === "live" ? expectedMove(chain) : null;
    const moveLine = element("options-move");
    moveLine.hidden = move === null;
    moveLine.textContent = move ? `📏 ${moveSentence(move)}` : "";
    const badge = element("options-source");
    badge.textContent =
      chain.source === "live"
        ? "Live quotes"
        : "Estimated prices · live chain unavailable";
    badge.dataset.source = chain.source;
    badge.title =
      chain.source === "live"
        ? "Real bids and asks from Yahoo Finance"
        : "Black-Scholes prices from the stock's own volatility over the past year";
  }

  /** The IV rank strip: are this stock's options cheap or expensive right now? */
  async function renderIvRank(forSymbol: string) {
    ivSymbol = forSymbol;
    const strip = element("options-iv");
    strip.hidden = true;
    const rank = await loadIvRank(forSymbol);
    if (forSymbol !== ivSymbol || !rank) return;
    element("options-iv-text").textContent = ivRankText(rank);
    const marker = element("options-iv-marker");
    marker.style.left = `${rank.rank}%`;
    strip.dataset.verdict = rank.verdict;
    strip.title = ivRankDetail(rank);
    strip.hidden = false;
  }

  function renderExpirations() {
    if (!chain) return;
    const select = element<HTMLSelectElement>("expiration-select");
    const now = Date.now() / 1000;
    const wanted = chain.expirations.map(String);
    const current = [...select.options].map((option) => option.value);
    if (wanted.join() !== current.join()) {
      select.replaceChildren(
        ...chain.expirations.map((date) => {
          const days = daysUntil(date, now);
          const label = `${formatExpiration(date, now)} (${days === 0 ? "today" : `${days}d`})`;
          return new Option(label, String(date));
        }),
      );
    }
    select.value = String(chain.expiration);
  }

  function chainCell(
    text: string,
    quote: OptionQuote | undefined,
    className = "",
  ): HTMLTableCellElement {
    const td = document.createElement("td");
    td.textContent = quote ? text : "";
    const classes = [className];
    if (quote) {
      td.dataset.contract = quote.contractSymbol;
      classes.push("tradable");
      if (quote.inTheMoney) classes.push("itm");
      if (quote.contractSymbol === selected?.quote.contractSymbol) {
        classes.push("selected");
      }
    }
    td.className = classes.filter(Boolean).join(" ");
    return td;
  }

  /** Contracts trading more today than their open interest, by contract symbol. */
  let unusual = new Map<string, string>();

  /** The six cells for one side, in the order given (calls read outward-in, puts inward-out). */
  function sideCells(quote: OptionQuote | undefined, order: string[]) {
    const values: Record<string, string> = quote
      ? {
          delta: quote.greeks ? quote.greeks.delta.toFixed(2) : "—",
          iv: quote.impliedVolatility
            ? `${(quote.impliedVolatility * 100).toFixed(1)}%`
            : "—",
          oi: numberOrDash(quote.openInterest),
          volume: numberOrDash(quote.volume),
          bid: priceOrDash(quote.bid),
          ask: priceOrDash(quote.ask),
        }
      : {};
    const flagged = quote ? unusual.get(quote.contractSymbol) : undefined;
    return order.map((key) => {
      const td = chainCell(
        values[key] ?? "",
        quote,
        key === "bid" || key === "ask" ? "price" : "muted",
      );
      if (flagged && key === "volume") {
        td.classList.add("unusual");
        td.title = `Unusual: ${flagged}`;
      }
      return td;
    });
  }

  /** The strip above the chain naming the contracts with unusual volume. */
  function renderUnusual() {
    if (!chain) return;
    const now = Date.now() / 1000;
    const found = unusualActivity(chain, now);
    unusual = new Map(
      found.map((item) => [item.quote.contractSymbol, unusualText(item)]),
    );
    // Same-day contracts are never flagged; say why instead of showing nothing.
    // Contracts this close to expiring are never flagged; say why instead.
    const sameDay = expiresTooSoon(chain, now) && chain.source === "live";
    element("unusual-today").hidden = !sameDay;
    element("unusual-list").hidden = sameDay;
    const strip = element("unusual-strip");
    strip.hidden = (found.length === 0 && !sameDay) || view !== "chain";
    element("unusual-list").replaceChildren(
      ...found.slice(0, 5).map((item) => {
        const pick = document.createElement("button");
        pick.type = "button";
        pick.className = "unusual-pick";
        const name = document.createElement("strong");
        name.textContent = contractLabel(chain!.symbol, item.quote);
        const detail = document.createElement("span");
        detail.textContent = unusualText(item);
        pick.append(name, detail);
        pick.title = "Open this contract in the order ticket";
        pick.addEventListener("click", () => selectQuote(item.quote));
        return pick;
      }),
    );
    element("unusual-more").textContent =
      found.length > 5
        ? `and ${found.length - 5} more, marked in the chain`
        : "";
  }

  let chainFilter: ChainFilter = loadChainFilter(localStorage);
  const withinSelect = element<HTMLSelectElement>("chain-within");
  const deltaSelect = element<HTMLSelectElement>("chain-delta");
  withinSelect.value =
    chainFilter.within === null ? "" : String(chainFilter.within);
  deltaSelect.value = chainFilter.activeDelta ? "active" : "any";
  const onFilterChange = () => {
    chainFilter = {
      within: withinSelect.value === "" ? null : Number(withinSelect.value),
      activeDelta: deltaSelect.value === "active",
    };
    try {
      saveChainFilter(localStorage, chainFilter);
    } catch {
      // The choice lasts until the page closes.
    }
    scrollToMoney = true;
    renderChain();
  };
  withinSelect.addEventListener("change", onFilterChange);
  deltaSelect.addEventListener("change", onFilterChange);

  function renderChain() {
    if (!chain) return;
    renderUnusual();
    const byStrike = new Map<
      number,
      { call?: OptionQuote; put?: OptionQuote }
    >();
    for (const call of chain.calls) byStrike.set(call.strike, { call });
    for (const put of chain.puts) {
      byStrike.set(put.strike, { ...byStrike.get(put.strike), put });
    }
    const allStrikes = [...byStrike.keys()].sort((a, b) => a - b);
    const spot = chain.underlyingPrice;
    const strikes = allStrikes.filter((strike) => {
      const { call, put } = byStrike.get(strike) ?? {};
      return rowVisible(
        {
          strike,
          callDelta: call?.greeks?.delta ?? null,
          putDelta: put?.greeks?.delta ?? null,
        },
        spot,
        chainFilter,
      );
    });
    const filtered = chainFilter.within !== null || chainFilter.activeDelta;
    element("chain-count").textContent = filtered
      ? `Showing ${strikes.length} of ${allStrikes.length} strikes`
      : `${allStrikes.length} strikes`;
    const rows: HTMLTableRowElement[] = [];
    let spotShown = false;
    let spotRow: HTMLTableRowElement | null = null;
    for (const strike of strikes) {
      if (!spotShown && strike > chain.underlyingPrice) {
        spotRow = spotDivider(chain);
        rows.push(spotRow);
        spotShown = true;
      }
      const { call, put } = byStrike.get(strike) ?? {};
      const row = document.createElement("tr");
      const strikeCell = document.createElement("td");
      strikeCell.className = "strike";
      strikeCell.textContent = strike.toFixed(2);
      row.append(
        ...sideCells(call, ["delta", "iv", "oi", "volume", "bid", "ask"]),
        strikeCell,
        ...sideCells(put, ["bid", "ask", "volume", "oi", "iv", "delta"]),
      );
      rows.push(row);
    }
    if (!spotShown) {
      spotRow = spotDivider(chain);
      rows.push(spotRow);
    }
    element("chain-rows").replaceChildren(...rows);
    message.hidden = strikes.length > 0;
    message.textContent =
      allStrikes.length === 0
        ? "No contracts for this expiration."
        : "No strikes match these filters. Set Strikes to All or Delta to Any.";
    if (scrollToMoney && spotRow) {
      scrollToMoney = false;
      chainWrap.scrollTop =
        spotRow.offsetTop - chainWrap.clientHeight / 2 + spotRow.clientHeight;
    }
  }

  function spotDivider(current: OptionChain): HTMLTableRowElement {
    const row = document.createElement("tr");
    row.className = "spot-row";
    const td = document.createElement("td");
    td.colSpan = 13;
    td.textContent = `${current.symbol} ${current.underlyingPrice.toFixed(2)}`;
    row.append(td);
    return row;
  }

  // ---------- Order ticket ----------

  function buyPrice(quote: OptionQuote) {
    return quote.ask > 0 ? quote.ask : quote.last;
  }

  function sellPrice(quote: OptionQuote) {
    return quote.bid > 0 ? quote.bid : quote.last;
  }

  function contracts(): number {
    return Number(element<HTMLInputElement>("option-quantity").value);
  }

  function renderTicket() {
    element("option-pick-hint").hidden = selected !== null;
    element("option-ticket").hidden = selected === null;
    if (!selected) return;
    const { underlying, quote } = selected;
    element("option-contract").textContent = contractLabel(underlying, quote);
    element("option-bid").textContent = priceOrDash(quote.bid);
    element("option-ask").textContent = priceOrDash(quote.ask);
    element("option-mark").textContent = optionMark(quote).toFixed(2);

    const greeks = quote.greeks;
    element("greek-delta").textContent = greeks ? greeks.delta.toFixed(3) : "—";
    element("greek-gamma").textContent = greeks ? greeks.gamma.toFixed(4) : "—";
    // Near expiration the math's one-day decay can exceed what the option is worth; it can only lose that much.
    const dailyDecay = greeks
      ? Math.max(greeks.theta, -optionMark(quote)) * CONTRACT_SIZE
      : null;
    element("greek-theta").textContent =
      dailyDecay === null ? "—" : `${formatSignedMoney(dailyDecay)}/day`;
    element("greek-vega").textContent = greeks
      ? formatMoney(greeks.vega * CONTRACT_SIZE)
      : "—";

    const quantity = contracts();
    const held = store.account.options[quote.contractSymbol];
    const position = held?.quantity ?? 0;
    for (const side of ["buy", "sell"] as const) {
      element(`payoff-side-${side}`).setAttribute(
        "aria-pressed",
        String(ticketSide === side),
      );
    }
    const premium = ticketSide === "buy" ? buyPrice(quote) : sellPrice(quote);
    const total = formatMoney(quantity * premium * CONTRACT_SIZE);
    const breakeven =
      quote.type === "call" ? quote.strike + premium : quote.strike - premium;
    let estimate = "";
    if (quantity > 0 && premium > 0) {
      if (ticketSide === "buy") {
        estimate =
          position < 0
            ? `Buying back costs ≈ ${total} and frees its collateral.`
            : `Buy cost ≈ ${total} (the most you can lose) · breakeven ${formatMoney(breakeven)} at expiration`;
      } else if (position > 0) {
        estimate = `Selling to close brings in ≈ ${total}.`;
      } else {
        estimate = `You collect ≈ ${total} now (the most you can make) · ${collateralText(underlying, quote, Math.floor(quantity), premium)} · breakeven ${formatMoney(breakeven)} at expiration`;
      }
    }
    element("option-estimate").textContent = estimate;
    // Only for opening a trade: closing one locks in what it made already.
    const opening = ticketSide === "buy" ? position >= 0 : position <= 0;
    renderChance(quote, premium, opening && quantity > 0 && premium > 0);
    drawPayoffFor(quote, premium, quantity);
    element("option-buy").textContent = position < 0 ? "Buy to close" : "Buy";
    element("option-sell").textContent =
      position > 0 ? "Sell to close" : "Sell to open";
    element("option-holding").textContent =
      position > 0
        ? `You hold ${position} at ${formatMoney(held.averageCost)}.`
        : position < 0
          ? `You sold ${-position} at ${formatMoney(held.averageCost)}. Buy to close ends it.`
          : `Available to trade: ${formatMoney(buyingPower(store.account))}`;
  }

  /** What selling `quantity` of `quote` to open would set aside, in plain words. */
  /** "🎯 38% chance of a profit at expiration", from the contract's own IV. */
  function renderChance(quote: OptionQuote, premium: number, show: boolean) {
    const line = element("option-chance");
    const volatility =
      quote.impliedVolatility ?? (chain ? atmImpliedVolatility(chain) : null);
    const chance =
      show && volatility && chain
        ? chanceOfProfit(
            [
              {
                kind: quote.type,
                side: ticketSide,
                strike: quote.strike,
                price: premium,
              },
            ],
            chain.underlyingPrice,
            volatility,
            yearsUntil(quote.expiration, Date.now() / 1000),
          )
        : null;
    line.hidden = chance === null;
    if (chance === null || !volatility) return;
    line.textContent = `🎯 ${chanceText(chance)} chance of a profit at expiration`;
    line.title = chanceDetail(volatility);
  }

  function collateralText(
    underlying: string,
    quote: OptionContract,
    quantity: number,
    premium: number,
  ): string {
    try {
      const after = placeOptionOrder(
        store.account,
        { underlying, contract: quote, side: "sell", quantity },
        premium,
        Date.now(),
      );
      const needed = optionCollateral(after) - optionCollateral(store.account);
      if (needed > 0) {
        return `sets aside ${formatMoney(needed)} of cash until you buy it back or it expires`;
      }
      return quote.type === "call"
        ? "covered by shares or a call you hold, so no cash is set aside"
        : "covered by a put you hold, so no cash is set aside";
    } catch (error) {
      return (error as Error).message;
    }
  }

  let payoffKey = "";

  /** Redraws the payoff chart only when something visible would change, so hovering isn't interrupted. */
  function drawPayoffFor(
    quote: OptionQuote,
    premium: number,
    quantity: number,
  ) {
    const spot = chain?.underlyingPrice ?? 0;
    const figure = element("payoff-chart").closest("figure") as HTMLElement;
    figure.hidden = !(premium > 0 && quantity > 0 && spot > 0);
    if (figure.hidden) return;
    const key = [
      quote.contractSymbol,
      ticketSide,
      premium,
      quantity,
      spot.toFixed(1),
    ].join();
    if (key === payoffKey) return;
    payoffKey = key;
    drawPayoff(element("payoff-chart"), element("payoff-readout"), {
      type: quote.type,
      strike: quote.strike,
      premium,
      contracts: quantity,
      side: ticketSide,
      spot,
      volatility: quote.impliedVolatility,
      years: yearsUntil(quote.expiration, Date.now() / 1000),
    });
  }

  function placeOrder(side: Side) {
    const status = element("option-status");
    if (!selected) return;
    const { underlying, quote } = selected;
    const premium = side === "buy" ? buyPrice(quote) : sellPrice(quote);
    try {
      const quantity = contracts();
      const before = store.account.options[quote.contractSymbol]?.quantity ?? 0;
      setAccount(
        placeOptionOrder(
          store.account,
          {
            underlying,
            contract: {
              contractSymbol: quote.contractSymbol,
              type: quote.type,
              strike: quote.strike,
              expiration: quote.expiration,
            },
            side,
            quantity,
          },
          premium,
          Date.now(),
        ),
      );
      const verb =
        side === "buy"
          ? before < 0
            ? "Bought back"
            : "Bought"
          : before > 0
            ? "Sold"
            : "Sold to open";
      status.textContent = `${verb} ${quantity} ${contractLabel(underlying, quote)} at ${formatMoney(premium)}.`;
      status.className = `order-status ${side === "buy" ? "up" : "down"}`;
    } catch (error) {
      status.textContent = (error as Error).message;
      status.className = "order-status error";
    }
  }

  // ---------- Held options ----------

  function renderHeld() {
    strategyCards.render();
    const line = greeksLine(portfolioGreeks(store.account, heldGreeks));
    element("options-greeks").hidden = line === "";
    element("options-greeks").textContent = line;
    scenarioPanel.render();
    // Contracts in a strategy show on its card; only what's left shows here.
    const grouped = groupedQuantities(store.account);
    const all = Object.values(store.account.options);
    const held = all
      .map((position) => ({
        ...position,
        quantity: position.quantity - (grouped[position.contractSymbol] ?? 0),
      }))
      .filter((position) => position.quantity !== 0);
    element("my-options").replaceChildren(
      ...held.map((position) => {
        const mark = store.prices[position.contractSymbol];
        const pnl = optionUnrealizedPnl(position, mark ?? position.averageCost);
        const item = document.createElement("button");
        item.type = "button";
        item.className = "my-option";
        item.title = "Show this contract's chain";
        item.addEventListener("click", () => {
          void load(position.underlying, position.expiration);
        });
        const name = document.createElement("strong");
        name.textContent = contractLabel(position.underlying, position);
        const detail = document.createElement("span");
        detail.className = "muted";
        detail.textContent = `${position.quantity > 0 ? `${position.quantity} × paid` : `Sold ${-position.quantity} × received`} ${formatMoney(position.averageCost)} · mark ${mark === undefined ? "…" : formatMoney(mark)}`;
        const pnlText = document.createElement("span");
        pnlText.className = direction(pnl);
        pnlText.textContent = formatSignedMoney(pnl);
        item.append(name, detail, pnlText);
        return item;
      }),
    );
    element("my-options-empty").hidden = all.length > 0;
  }

  function render() {
    if (!visible) return;
    renderTicket();
    renderHeld();
  }

  /** Puts a contract in the order ticket. */
  function selectQuote(quote: OptionQuote) {
    if (!chain) return;
    selected = { underlying: chain.symbol, quote };
    element("option-status").textContent = "";
    renderChain();
    renderTicket();
  }

  // ---------- Wiring ----------

  element("chain-rows").addEventListener("click", (event) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>(
      "td[data-contract]",
    );
    if (!cell || !chain) return;
    const quote = [...chain.calls, ...chain.puts].find(
      (candidate) => candidate.contractSymbol === cell.dataset.contract,
    );
    if (quote) selectQuote(quote);
  });
  element("expiration-select").addEventListener("change", (event) => {
    void load(symbol, Number((event.target as HTMLSelectElement).value));
  });
  element("option-quantity").addEventListener("input", renderTicket);
  element("options-view-chain").addEventListener("click", () =>
    showView("chain"),
  );
  element("options-view-builder").addEventListener("click", () =>
    showView("builder"),
  );
  for (const side of ["buy", "sell"] as const) {
    element(`payoff-side-${side}`).addEventListener("click", () => {
      ticketSide = side;
      renderTicket();
    });
  }
  element("option-buy").addEventListener("click", () => placeOrder("buy"));
  element("option-sell").addEventListener("click", () => placeOrder("sell"));
  onStoreChange(render);

  return {
    show() {
      visible = true;
      if (!symbol) void load(savedSymbol());
      render();
      const stopChain = repeat(() => void poll(), CHAIN_POLL_MS);
      const stopHeld = repeat(
        () =>
          void refreshHeldOptions(
            expiration === undefined ? undefined : { symbol, expiration },
          ),
        HELD_POLL_MS,
      );
      stopPolling = () => {
        stopChain();
        stopHeld();
      };
    },
    hide() {
      visible = false;
      stopPolling();
    },
    openSymbol(next: string, nextExpiration?: number) {
      void load(next, nextExpiration);
    },
  };
}
