// The row of buttons the extension puts above a table on UIU's pages.

/**
 * Puts the row above `table`. Safe to call again: a row that is still in front of its table stays as it is.
 * buttons: [{ label, run: async () => what to tell the student }]
 */
export function placeBar(id, table, buttons) {
  const old = document.getElementById(id);
  if (old && table && old.nextElementSibling === table) return;
  old?.remove();
  if (!table) return;
  const bar = document.createElement("div");
  bar.id = id;
  bar.className = "cce-capture";
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  for (const { label, run } of buttons) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", async () => {
      button.disabled = true;
      let text = "Something went wrong. Try again.";
      try { text = await run(); } catch { /* the extension was updated or removed */ }
      status.textContent = chrome.runtime?.id ? text : "Reload this page, then try again.";
      button.disabled = false;
    });
    bar.append(button);
  }
  bar.append(status);
  table.before(bar);
}
