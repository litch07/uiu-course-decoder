// The More button of a page and the Download button of a paper: a short list of actions that opens under it.
// Markup: .menu or .download-menu with a button that has aria-controls, and the list it names.
import { $, $$ } from "../dom.js";

const MENUS = ".menu, .download-menu";

// Headers can wrap or resize while the menu is open. Keep its edges inside the window.
function fitMenu(list) {
  const margin = 12;
  list.style.right = "0px";
  const { left, top } = list.getBoundingClientRect();
  list.style.right = Math.min(0, left - margin) + "px";
  list.style.maxHeight = Math.max(0, innerHeight - top - margin) + "px";
}

// The saved-routine menu lives inside a scrolling body, below or above its trigger.
function fitBodyMenu(list) {
  const body = list.closest(".body").getBoundingClientRect();
  const trigger = list.parentElement.getBoundingClientRect();
  list.classList.toggle("opens-up", body.bottom - trigger.bottom < list.offsetHeight + 4 && trigger.top > body.top + list.offsetHeight + 4);
}

function setOpen(menu, open) {
  $("[aria-controls]", menu).setAttribute("aria-expanded", String(open));
  const list = $(".menu-list", menu);
  list.hidden = !open;
  if (open && menu.closest(".header")) fitMenu(list);
  if (open && menu.closest(".exam-history")) fitBodyMenu(list);
}

/** Closes the open menu. Returns false when there is none. */
export function closeMenu() {
  const open = $$(MENUS).find(menu => !$(".menu-list", menu).hidden);
  if (open) setOpen(open, false);
  return !!open;
}

export function setupMenus() {
  window.addEventListener("resize", () => {
    for (const list of $$(".header .menu-list:not([hidden])")) fitMenu(list);
    for (const list of $$(".exam-history .menu-list:not([hidden])")) fitBodyMenu(list);
  });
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
