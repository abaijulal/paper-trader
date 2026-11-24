import type { KeyValueStorage } from "./portfolio";

/**
 * Separate paper accounts, like "Day trading" and "Options practice". Each
 * keeps its own cash, positions, trades, account-value history, AI coach
 * result, and monthly goals; everything else in the app (watchlist, alerts, plans, lessons,
 * badges, replays) is shared.
 */

export interface AccountInfo {
  id: string;
  name: string;
  /** Milliseconds since 1970. */
  createdAt: number;
}

export interface AccountRegistry {
  /** The account every page is showing. */
  active: string;
  /** Oldest first. */
  list: AccountInfo[];
}

const REGISTRY_KEY = "paper-accounts-v1";
/** The first account: it keeps the storage keys the app used before accounts existed. */
export const MAIN_ID = "main";
export const MAX_ACCOUNTS = 8;
export const MAX_NAME = 30;

/** What each account saves separately, by its old (Main account) key. */
const PER_ACCOUNT_KEYS = [
  "paper-account-v1",
  "paper-equity-v1",
  "paper-analysis-v1",
  "paper-goals-v1",
  "paper-challenge-v1",
] as const;

export type PerAccountKey = (typeof PER_ACCOUNT_KEYS)[number];

/** The storage key for one account's saved data: Main uses the original key. */
export function accountStorageKey(base: PerAccountKey, id: string): string {
  return id === MAIN_ID ? base : `${base}:${id}`;
}

const defaultRegistry = (): AccountRegistry => ({
  active: MAIN_ID,
  list: [{ id: MAIN_ID, name: "Main account", createdAt: 0 }],
});

export function loadRegistry(storage: KeyValueStorage): AccountRegistry {
  try {
    const saved = JSON.parse(
      storage.getItem(REGISTRY_KEY) ?? "null",
    ) as Partial<AccountRegistry> | null;
    const list = Array.isArray(saved?.list)
      ? saved.list.filter(
          (item): item is AccountInfo =>
            typeof item?.id === "string" && typeof item?.name === "string",
        )
      : [];
    if (list.length === 0) return defaultRegistry();
    const active = list.some((item) => item.id === saved?.active)
      ? (saved!.active as string)
      : list[0].id;
    return { active, list };
  } catch {
    return defaultRegistry();
  }
}

export function saveRegistry(
  storage: KeyValueStorage,
  registry: AccountRegistry,
): void {
  storage.setItem(REGISTRY_KEY, JSON.stringify(registry));
}

export const activeAccount = (registry: AccountRegistry): AccountInfo =>
  registry.list.find((item) => item.id === registry.active) ?? registry.list[0];

/** Why a name can't be used, or null if it can. */
function nameProblem(
  registry: AccountRegistry,
  rawName: string,
  except?: string,
): string | null {
  const name = rawName.trim();
  if (!name) return "Give the account a name, like Day trading.";
  if (name.length > MAX_NAME) {
    return `Keep the name to ${MAX_NAME} characters or fewer.`;
  }
  const taken = registry.list.some(
    (item) =>
      item.id !== except && item.name.toLowerCase() === name.toLowerCase(),
  );
  return taken ? `You already have an account called ${name}.` : null;
}

/** Adds an account and makes it the active one, or says why it can't. */
export function createAccount(
  registry: AccountRegistry,
  rawName: string,
  now: number,
): AccountRegistry | string {
  const problem = nameProblem(registry, rawName);
  if (problem) return problem;
  if (registry.list.length >= MAX_ACCOUNTS) {
    return `You can have up to ${MAX_ACCOUNTS} accounts. Delete one first.`;
  }
  const id = `a${now.toString(36)}`;
  return {
    active: id,
    list: [...registry.list, { id, name: rawName.trim(), createdAt: now }],
  };
}

export function renameAccount(
  registry: AccountRegistry,
  id: string,
  rawName: string,
): AccountRegistry | string {
  const problem = nameProblem(registry, rawName, id);
  if (problem) return problem;
  return {
    ...registry,
    list: registry.list.map((item) =>
      item.id === id ? { ...item, name: rawName.trim() } : item,
    ),
  };
}

/**
 * Removes an account and erases its saved data. The account in use can't be
 * deleted (switch first), and neither can the last one.
 */
export function deleteAccount(
  storage: KeyValueStorage & Pick<Storage, "removeItem">,
  registry: AccountRegistry,
  id: string,
): AccountRegistry | string {
  if (id === registry.active) {
    return "Switch to another account before deleting this one.";
  }
  if (registry.list.length <= 1) return "You need at least one account.";
  if (!registry.list.some((item) => item.id === id)) return "No such account.";
  for (const base of PER_ACCOUNT_KEYS) {
    storage.removeItem(accountStorageKey(base, id));
  }
  return { ...registry, list: registry.list.filter((item) => item.id !== id) };
}

export function switchAccount(
  registry: AccountRegistry,
  id: string,
): AccountRegistry {
  return registry.list.some((item) => item.id === id)
    ? { ...registry, active: id }
    : registry;
}
