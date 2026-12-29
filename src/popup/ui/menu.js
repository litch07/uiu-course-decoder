// The More button of a page and the Download button of a paper: a short list of actions that opens under it.
// Markup: .menu or .download-menu with a button that has aria-controls, and the list it names.
import { $, $$ } from "../dom.js";

const MENUS = ".menu, .download-menu";

function setOpen(menu, open) {
  $("[aria-controls]", menu).setAttribute("aria-expanded", String(open));
  $(".menu-list", menu).hidden = !open;
}

/** Closes the open menu. Returns false when there is none. */
export function closeMenu() {
  const open = $$(MENUS).find(menu => !$(".menu-list", menu).hidden);
  if (open) setOpen(open, false);
  return !!open;
}

export function setupMenus() {
  for (const menu of $$(MENUS)) {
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
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        if (list.hidden) setOpen(menu, true);
        const items = $$("button", list).filter(item => item.checkVisibility());
        const at = items.indexOf(document.activeElement);
        return items.at(at < 0 ? Math.min(step, 0) : (at + step) % items.length).focus();
      }
      if (event.key !== "Escape" || list.hidden) return;
      event.preventDefault();
      setOpen(menu, false);
      button.focus();
    });
    menu.addEventListener("focusout", ({ relatedTarget }) => { if (relatedTarget && !menu.contains(relatedTarget)) setOpen(menu, false); });
    document.addEventListener("pointerdown", ({ target }) => { if (!list.hidden && !menu.contains(target)) setOpen(menu, false); });
  }
}
