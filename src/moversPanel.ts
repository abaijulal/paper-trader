import { element } from "./dom";
import { direction, formatMoney } from "./format";
import { fetchMovers, type Mover, type MoverLists } from "./marketApi";
import { moverNote, shortCount } from "./movers";

/** The lists change all day; reload when the view opens after this long. */
const STALE_MS = 60_000;

const LISTS: { key: keyof MoverLists; title: string; empty: string }[] = [
  { key: "gainers", title: "Top gainers", empty: "No gainers right now." },
  { key: "losers", title: "Top losers", empty: "No losers right now." },
  { key: "active", title: "Most active", empty: "No volume data right now." },
];

const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

/** The Movers view on Ideas: today's biggest gainers, losers, and most traded stocks. */
export function createMoversPanel(openSymbol: (symbol: string) => void) {
  const status = element("movers-status");
  const columns = element("movers-lists");
  let loadedAt = 0;
  let loading = false;

  function row(mover: Mover): HTMLLIElement {
    const item = document.createElement("li");
    const link = document.createElement("button");
    link.type = "button";
    link.className = "mover";
    link.title = `Open ${mover.symbol} on Trade`;
    link.addEventListener("click", () => openSymbol(mover.symbol));
    const symbol = document.createElement("strong");
    symbol.textContent = mover.symbol;
    const name = document.createElement("span");
    name.className = "muted mover-name";
    name.textContent = mover.name;
    const price = document.createElement("span");
    price.className = "mover-price";
    price.textContent = formatMoney(mover.price);
    const change = document.createElement("span");
    change.className = `mover-change ${direction(mover.change)}`;
    change.textContent = `${mover.changePercent >= 0 ? "+" : "−"}${Math.abs(mover.changePercent).toFixed(2)}%`;
    const volume = document.createElement("span");
    volume.className = "muted mover-volume";
    volume.textContent = `Vol ${shortCount(mover.volume)}`;
    link.append(symbol, price, change, name, volume);
    const note = moverNote(mover);
    if (note) {
      const tip = document.createElement("span");
      tip.className = "mover-note";
      tip.textContent = note;
      link.append(tip);
    }
    item.append(link);
    return item;
  }

  function render(lists: MoverLists) {
    columns.replaceChildren(
      ...LISTS.map(({ key, title, empty }) => {
        const section = document.createElement("section");
        section.className = "card movers-list";
        section.setAttribute("aria-labelledby", `movers-${key}-heading`);
        const heading = document.createElement("h2");
        heading.id = `movers-${key}-heading`;
        heading.textContent = title;
        const list = document.createElement("ol");
        list.append(...lists[key].map(row));
        section.append(heading, list);
        if (lists[key].length === 0) {
          const note = document.createElement("p");
          note.className = "empty";
          note.textContent = empty;
          section.append(note);
        }
        return section;
      }),
    );
  }

  async function load() {
    if (loading) return;
    loading = true;
    status.className = "muted";
    status.textContent =
      loadedAt === 0 ? "Loading today's movers…" : "Refreshing…";
    try {
      const lists = await fetchMovers();
      loadedAt = Date.now();
      render(lists);
      status.textContent = `US stocks from Yahoo Finance. Updated ${timeFormat.format(loadedAt)}. Click one to open its chart. Big movers can reverse fast: they're ideas to study, not tips.`;
    } catch {
      status.className = "error";
      status.textContent =
        loadedAt === 0
          ? "Couldn't load today's movers. Press Rescan to try again."
          : "Couldn't refresh the movers; showing the last list. Press Rescan to try again.";
    } finally {
      loading = false;
    }
  }

  return {
    /** Loads the lists when the view opens, if they're missing or old. */
    show() {
      if (Date.now() - loadedAt > STALE_MS) void load();
    },
    refresh: () => void load(),
  };
}
