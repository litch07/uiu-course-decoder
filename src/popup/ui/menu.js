// The More button of a page: a short list of rare actions that opens under it.
// Markup: .menu with a button that has aria-controls, and the list it names.
import { $, $$ } from "../dom.js";

function setOpen(menu, open) {
  $("[aria-controls]", menu).setAttribute("aria-expanded", String(open));
  $(".menu-list", menu).hidden = !open;
}

/** Closes the open menu. Returns false when there is none. */
export function closeMenu() {
  const open = $$(".menu").find(menu => !$(".menu-list", menu).hidden);
  if (open) setOpen(open, false);
  return !!open;
}

export function setupMenus() {
  for (const menu of $$(".menu")) {
    const button = $("[aria-controls]", menu);
    const list = $(".menu-list", menu);
    button.addEventListener("click", () => setOpen(menu, list.hidden));
    // The focus is back on the button before an action opens a dialog, which returns it there.
    list.addEventListener("click", event => {
      if (!event.target.closest("button")) return;
      setOpen(menu, false);
      button.focus();
    }, { capture: true });
    menu.addEventListener("keydown", event => {
      if (event.key !== "Escape" || list.hidden) return;
      event.preventDefault();
      setOpen(menu, false);
      button.focus();
    });
    menu.addEventListener("focusout", ({ relatedTarget }) => { if (relatedTarget && !menu.contains(relatedTarget)) setOpen(menu, false); });
    document.addEventListener("pointerdown", ({ target }) => { if (!list.hidden && !menu.contains(target)) setOpen(menu, false); });
  }
}
