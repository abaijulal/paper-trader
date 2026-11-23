import { element } from "./dom";
import { stockNotes } from "./stockNotes";

/** The note line under the stock's name on Trade: shows, adds, edits, or clears it. */
export function createStockNoteControls(currentSymbol: () => string) {
  const text = element("stock-note-text");
  const edit = element<HTMLButtonElement>("stock-note-edit");
  const form = element<HTMLFormElement>("stock-note-form");
  const input = element<HTMLInputElement>("stock-note-input");
  let editing = false;

  function render() {
    const note = stockNotes.get(currentSymbol());
    form.hidden = !editing;
    text.hidden = editing || !note;
    edit.hidden = editing;
    text.textContent = note ? `📝 ${note}` : "";
    edit.textContent = note ? "Edit" : "+ Add note";
    edit.setAttribute(
      "aria-label",
      note
        ? `Edit your note on ${currentSymbol()}`
        : `Add a note on ${currentSymbol()}`,
    );
  }

  function close() {
    editing = false;
    render();
  }

  edit.addEventListener("click", () => {
    editing = true;
    input.value = stockNotes.get(currentSymbol());
    render();
    input.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    // Saving an empty note removes it.
    stockNotes.set(currentSymbol(), input.value);
    close();
  });
  element("stock-note-cancel").addEventListener("click", close);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  stockNotes.onChange(render);

  return {
    /** Call when the stock changes; an unsaved edit is dropped. */
    render() {
      editing = false;
      render();
    },
  };
}
