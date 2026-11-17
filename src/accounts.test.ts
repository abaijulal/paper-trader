import { describe, expect, it } from "vitest";
import {
  accountStorageKey,
  activeAccount,
  type AccountRegistry,
  createAccount,
  deleteAccount,
  loadRegistry,
  MAX_ACCOUNTS,
  renameAccount,
  saveRegistry,
  switchAccount,
} from "./accounts";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const created = (registry: AccountRegistry, name: string, now: number) => {
  const result = createAccount(registry, name, now);
  if (typeof result === "string") throw new Error(result);
  return result;
};

describe("separate accounts", () => {
  it("starts with one Main account using the original storage keys", () => {
    const registry = loadRegistry(memoryStorage());
    expect(activeAccount(registry)).toMatchObject({
      id: "main",
      name: "Main account",
    });
    expect(accountStorageKey("paper-account-v1", "main")).toBe(
      "paper-account-v1",
    );
    expect(accountStorageKey("paper-account-v1", "a1")).toBe(
      "paper-account-v1:a1",
    );
  });

  it("creates an account and switches to it", () => {
    const registry = created(loadRegistry(memoryStorage()), " Options ", 1000);
    expect(registry.list.map((item) => item.name)).toEqual([
      "Main account",
      "Options",
    ]);
    expect(activeAccount(registry).name).toBe("Options");
    expect(switchAccount(registry, "main").active).toBe("main");
    expect(switchAccount(registry, "nope")).toBe(registry);
  });

  it("refuses an empty, long, or repeated name, and too many accounts", () => {
    let registry = loadRegistry(memoryStorage());
    expect(createAccount(registry, "  ", 1)).toBe(
      "Give the account a name, like Day trading.",
    );
    expect(createAccount(registry, "x".repeat(31), 1)).toBe(
      "Keep the name to 30 characters or fewer.",
    );
    expect(createAccount(registry, "main ACCOUNT", 1)).toBe(
      "You already have an account called main ACCOUNT.",
    );
    for (let index = 1; index < MAX_ACCOUNTS; index++) {
      registry = created(registry, `Account ${index}`, index);
    }
    expect(createAccount(registry, "One more", 99)).toBe(
      "You can have up to 8 accounts. Delete one first.",
    );
  });

  it("renames an account, keeping names unique", () => {
    const registry = created(loadRegistry(memoryStorage()), "Options", 1);
    const renamed = renameAccount(registry, "main", "Day trading");
    expect(typeof renamed !== "string" && renamed.list[0].name).toBe(
      "Day trading",
    );
    expect(renameAccount(registry, "main", "options")).toBe(
      "You already have an account called options.",
    );
  });

  it("deletes another account and erases its saved data", () => {
    const storage = memoryStorage();
    let registry = created(loadRegistry(storage), "Options", 1000);
    const id = registry.active;
    storage.setItem(`paper-account-v1:${id}`, "{}");
    storage.setItem(`paper-equity-v1:${id}`, "[]");
    expect(deleteAccount(storage, registry, id)).toBe(
      "Switch to another account before deleting this one.",
    );
    registry = switchAccount(registry, "main");
    const after = deleteAccount(storage, registry, id);
    expect(typeof after !== "string" && after.list.map((i) => i.id)).toEqual([
      "main",
    ]);
    expect(storage.items.has(`paper-account-v1:${id}`)).toBe(false);
    expect(storage.items.has(`paper-equity-v1:${id}`)).toBe(false);
  });

  it("remembers accounts and which one is in use", () => {
    const storage = memoryStorage();
    saveRegistry(storage, created(loadRegistry(storage), "Options", 1));
    expect(activeAccount(loadRegistry(storage)).name).toBe("Options");
    storage.setItem("paper-accounts-v1", "{broken");
    expect(activeAccount(loadRegistry(storage)).id).toBe("main");
  });
});
