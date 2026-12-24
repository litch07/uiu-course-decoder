// The row of buttons the extension puts above a table on UIU's pages.

/** The page was read, but the background worker did not take it: it still runs code from before the last change of the extension. */
export const NOT_SAVED = "This was read but could not be saved. Reload UIU Course Decoder on your browser's extensions page, then reload this page and try again.";

/**
 * Puts the row above `table`. Safe to call again: a row that is still in front of its table stays as it is.
 * buttons: [{ label, run: async () => what to tell the student }]. run can also give { text, choices } to ask something: choices
 * are buttons like these, shown after the text until one is pressed. The first one has the focus, so it is the safe one.
 * about: shown with the extension's name and icon, for sites where nothing else is ours
 */
export function placeBar(id, table, buttons, about = "") {
  const old = document.getElementById(id);
  if (old && table && old.nextElementSibling === table) return;
  old?.remove();
  if (!table) return;
  const bar = document.createElement("div");
  bar.id = id;
  bar.className = "cce-capture";
  if (about) {
    bar.classList.add("cce-panel");
    const icon = document.createElement("img");
    icon.src = chrome.runtime.getURL("icons/icon48.png");
    icon.alt = "";
    const copy = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = "UIU Course Decoder";
    copy.append(name, about);
    bar.append(icon, copy);
  }
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  const answers = document.createElement("span");
  answers.className = "cce-answers";
  const makeButton = ({ label, run }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", async () => {
      const all = bar.querySelectorAll("button");
      for (const item of all) item.disabled = true;
      let result = "Something went wrong. Try again.";
      try { result = await run(); } catch { /* the extension was updated or removed */ }
      if (!chrome.runtime?.id) result = "Reload this page, then try again.";
      status.textContent = result.text ?? result;
      answers.replaceChildren(...(result.choices ?? []).map(makeButton));
      for (const item of all) item.disabled = false;
      // Disabling or removing the pressed button lost the focus.
      const next = answers.querySelector("button") ?? (button.isConnected ? button : bar.querySelector("button"));
      if (result.choices || document.activeElement === document.body) next.focus();
    });
    return button;
  };
  bar.append(...buttons.map(makeButton), status, answers);
  table.before(bar);
}
