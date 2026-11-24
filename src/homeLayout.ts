import type { KeyValueStorage } from "./portfolio";

const STORAGE_KEY = "paper-home-layout-v1";

/** The Home cards that can be hidden or moved, in their default order. */
export const HOME_CARDS = [
  { id: "plan", name: "Today's plan", selector: "#daily-plan" },
  { id: "recap", name: "Today's recap", selector: "#daily-recap" },
  { id: "goals", name: "Monthly goals", selector: "#goals-card" },
  { id: "challenge", name: "Prop firm challenge", selector: "#challenge-card" },
  { id: "review", name: "Last week's review", selector: "#weekly-review" },
  { id: "account", name: "Account value", selector: ".hero" },
  {
    id: "markets",
    name: "Markets",
    selector: '[aria-labelledby="markets-heading"]',
  },
  { id: "positions", name: "Your positions", selector: ".home-positions" },
  {
    id: "correlation",
    name: "How your positions move together",
    selector: "#correlation-card",
  },
  {
    id: "trades",
    name: "Recent trades",
    selector: '[aria-labelledby="home-trades-heading"]',
  },
  { id: "earnings", name: "Earnings coming up", selector: "#earnings-card" },
  { id: "events", name: "Market events coming up", selector: "#events-card" },
] as const;

export type HomeCardId = (typeof HOME_CARDS)[number]["id"];

export interface HomeLayout {
  /** Every card id, in the order shown. */
  order: HomeCardId[];
  /** Cards switched off. */
  hidden: HomeCardId[];
}

const ALL_IDS = HOME_CARDS.map((card) => card.id);
const isCardId = (value: unknown): value is HomeCardId =>
  ALL_IDS.includes(value as HomeCardId);

export const defaultLayout = (): HomeLayout => ({
  order: [...ALL_IDS],
  hidden: [],
});

/**
 * A layout safe to use: unknown or repeated cards are dropped, and cards added
 * to the app since it was saved go on the end, so a new card is never lost.
 */
export function normalizeLayout(saved: unknown): HomeLayout {
  const { order, hidden } = (saved ?? {}) as Partial<
    Record<keyof HomeLayout, unknown>
  >;
  const kept = [...new Set(Array.isArray(order) ? order.filter(isCardId) : [])];
  return {
    order: [...kept, ...ALL_IDS.filter((id) => !kept.includes(id))],
    hidden: [...new Set(Array.isArray(hidden) ? hidden.filter(isCardId) : [])],
  };
}

/** Moves a card one place up (-1) or down (+1); the ends stay put. */
export function moveCard(
  layout: HomeLayout,
  id: HomeCardId,
  step: -1 | 1,
): HomeLayout {
  const from = layout.order.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= layout.order.length) return layout;
  const order = [...layout.order];
  [order[from], order[to]] = [order[to], order[from]];
  return { ...layout, order };
}

/** Shows or hides a card. */
export function setCardShown(
  layout: HomeLayout,
  id: HomeCardId,
  shown: boolean,
): HomeLayout {
  const hidden = layout.hidden.filter((item) => item !== id);
  return { ...layout, hidden: shown ? hidden : [...hidden, id] };
}

export function loadLayout(storage: KeyValueStorage): HomeLayout {
  try {
    return normalizeLayout(JSON.parse(storage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    // A damaged save falls back to the default Home.
    return defaultLayout();
  }
}

export function saveLayout(storage: KeyValueStorage, layout: HomeLayout): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(layout));
}
