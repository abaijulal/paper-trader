import {
  accountStorageKey,
  activeAccount,
  type AccountInfo,
  type AccountRegistry,
  createAccount,
  deleteAccount,
  MAX_ACCOUNTS,
  MAX_NAME,
  renameAccount,
  saveRegistry,
  switchAccount,
} from "./accounts";
import { element } from "./dom";
import { formatMoney } from "./format";
import { loadAccount } from "./portfolio";
import { accounts } from "./store";

/**
 * The account button in the top bar and its menu: switch, create, rename, and
 * delete paper accounts. Switching reloads the page, so every page starts over
 * from the chosen account.
 */
export function createAccountMenu() {
  const button = element<HTMLButtonElement>("account-button");
  const panel = element("account-panel");
  const list = element("account-list");
  const status = element("account-status");
  let registry: AccountRegistry = accounts;
  /** The account being renamed, or the one waiting for a second Delete click. */
  let renaming: string | null = null;
  let deleteArmed: string | null = null;

  function say(text: string, tone: "" | "error" = "") {
    status.textContent = text;
    status.className = `order-status ${tone}`;
  }

  function useRegistry(next: AccountRegistry, reload: boolean) {
    registry = next;
    saveRegistry(localStorage, next);
    if (reload) {
      location.reload();
      return;
    }
    render();
  }

  /** "Cash $96,409 · 12 trades", read straight from the account's saved data. */
  function summary(item: AccountInfo): string {
    const saved = loadAccount(
      localStorage,
      accountStorageKey("paper-account-v1", item.id),
    );
    const trades = saved.trades.length;
    const held =
      Object.keys(saved.positions).length + Object.keys(saved.options).length;
    return `Cash ${formatMoney(saved.cash)} · ${trades} trade${trades === 1 ? "" : "s"}${held ? ` · ${held} open` : ""}`;
  }

  function row(item: AccountInfo): HTMLLIElement {
    const line = document.createElement("li");
    const current = item.id === registry.active;
    if (current) line.className = "current";
    const text = document.createElement("div");
    text.className = "account-text";
    if (renaming === item.id) {
      const form = document.createElement("form");
      form.className = "account-rename";
      const input = document.createElement("input");
      input.className = "quantity-input";
      input.value = item.name;
      input.maxLength = MAX_NAME;
      input.setAttribute("aria-label", `New name for ${item.name}`);
      const save = document.createElement("button");
      save.type = "submit";
      save.className = "primary-button";
      save.textContent = "Save";
      form.append(input, save);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const result = renameAccount(registry, item.id, input.value);
        if (typeof result === "string") {
          say(result, "error");
          return;
        }
        renaming = null;
        say(`Renamed to ${input.value.trim()}.`);
        useRegistry(result, false);
        if (current) button.textContent = `👤 ${activeAccount(result).name}`;
      });
      text.append(form);
      queueMicrotask(() => input.select());
    } else {
      const name = document.createElement("strong");
      name.textContent = current ? `${item.name} (in use)` : item.name;
      const detail = document.createElement("span");
      detail.className = "muted";
      detail.textContent = summary(item);
      text.append(name, detail);
    }
    const actions = document.createElement("div");
    actions.className = "account-actions";
    const action = (label: string, onClick: () => void, aria: string) => {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "text-link";
      control.textContent = label;
      control.setAttribute("aria-label", aria);
      control.addEventListener("click", onClick);
      actions.append(control);
      return control;
    };
    if (!current) {
      action(
        "Switch",
        () => useRegistry(switchAccount(registry, item.id), true),
        `Switch to ${item.name}`,
      );
    }
    if (renaming !== item.id) {
      action(
        "Rename",
        () => {
          renaming = item.id;
          deleteArmed = null;
          say("");
          render();
        },
        `Rename ${item.name}`,
      );
    }
    if (!current) {
      const armed = deleteArmed === item.id;
      const remove = action(
        armed ? "Click again to delete" : "Delete",
        () => {
          if (!armed) {
            deleteArmed = item.id;
            say(
              `Deleting ${item.name} erases its trades and history for good. Click again to confirm.`,
            );
            render();
            return;
          }
          const result = deleteAccount(localStorage, registry, item.id);
          if (typeof result === "string") {
            say(result, "error");
            return;
          }
          deleteArmed = null;
          say(`Deleted ${item.name}.`);
          useRegistry(result, false);
        },
        `Delete ${item.name}`,
      );
      remove.classList.add("danger");
    }
    line.append(text, actions);
    return line;
  }

  function render() {
    list.replaceChildren(...registry.list.map(row));
    const full = registry.list.length >= MAX_ACCOUNTS;
    element<HTMLInputElement>("account-new-name").disabled = full;
    element<HTMLButtonElement>("account-create").disabled = full;
    element("account-full").hidden = !full;
  }

  function open(show: boolean) {
    panel.hidden = !show;
    button.setAttribute("aria-expanded", String(show));
    if (show) {
      renaming = null;
      deleteArmed = null;
      say("");
      render();
    }
  }

  element("account-new").addEventListener("submit", (event) => {
    event.preventDefault();
    const result = createAccount(
      registry,
      element<HTMLInputElement>("account-new-name").value,
      Date.now(),
    );
    if (typeof result === "string") {
      say(result, "error");
      return;
    }
    // A new account starts with $100,000 the first time it loads.
    useRegistry(result, true);
  });
  button.textContent = `👤 ${activeAccount(registry).name}`;
  button.addEventListener("click", () => open(panel.hidden));
  element("account-close").addEventListener("click", () => {
    open(false);
    button.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      open(false);
      button.focus();
    }
  });
  // The path is taken when the click happens, so a button the menu just
  // redrew (and removed) still counts as inside it.
  document.addEventListener("click", (event) => {
    const path = event.composedPath();
    if (!panel.hidden && !path.includes(panel) && !path.includes(button)) {
      open(false);
    }
  });
}
