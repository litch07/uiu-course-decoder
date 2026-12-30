// Navigation: three tabs, Home, Today and All tools, on a phone also Plan and Results, and in a wide tab a menu, with the opened pages on top of each other (see page-stack.js).
// Each entry remembers its scroll position, its view state and the row that was pressed, so Back returns to exactly what the student left.
// In a tab and on a phone, the Back button of the browser or phone leads through the pages too, see “The Back button of the browser”.
import { createStack } from "../shared/page-stack.js";
import { createVisits } from "../shared/page-visits.js";
import { isTabPage, openInTab } from "../shared/tab-pages.js";
import { $, $$ } from "./dom.js";
import { cancelDialog } from "./ui/dialogs.js";
import { closeMenu } from "./ui/menu.js";

const TABS = ["home", "today", "tools"];
const PHONE_TABS = [...TABS, "plan", "results"];
/** The navigation above the pages in a wide browser tab. */
const MENU = ["week", "exams", "dates", "plan", "results", "catalog", "settings"];
// Deep links identify a child page independently of whether a drawer is visible.
const DETAIL = { catalog: "course", plan: "plan-add" };
const wide = matchMedia("(width >= 760px)");
const roomy = matchMedia("(width >= 960px)");

/** The page runs in a browser tab, not in the popup. See boot.js. */
export const inTab = () => document.documentElement.classList.contains("in-tab");
/** The extension has a page of its own: everywhere but in the popup of a computer. */
export const isPage = () => inTab() || document.documentElement.classList.contains("on-phone");
/** The tab is wide enough for the main navigation and page summary. */
export const isWide = () => inTab() && wide.matches;
/** A tab as narrow as a phone, or the extension opened from the menu of a phone: five tabs and one menu for rare actions. */
export const isPhone = () => isPage() && !wide.matches;
/** The page has the coloured top with its numbers: everywhere but in the popup of a computer. */
export const hasTop = () => isWide() || isPhone();
/** The tab is wide enough for parts side by side. */
export const hasRoom = () => inTab() && roomy.matches;

const pages = new Map(); // name -> { view, parent, section }
const isTab = name => (isPhone() ? PHONE_TABS : TABS).includes(name);
/** A wide tab has Today on Home. */
const placeOf = name => name === "today" && isWide() ? "home" : name;
const stack = createStack(isTab);
const drawn = new Map(); // name -> the entry its markup shows

/**
 * view: { enter(params, saved), leave?(), save?() -> state, canLeave?() -> Promise<boolean>, refresh?(keys), escape?() -> boolean, focus?(params) -> element }
 * parent: the page below it when it is opened from outside, unless it is a tab itself; "" for a tab everywhere
 * section: the data-view of its markup, when it shares it with another page
 */
export function register(name, view, { parent = "", section = name } = {}) {
  pages.set(name, { view, parent, section });
}

export const current = () => stack.top();

const section = name => $(`[data-view="${pages.get(name).section}"]`);
const scroller = name => $(".body", section(name));

/** The part of the menu the open page belongs to: its entry, or undefined. */
const areaEntry = () => stack.entries().findLast(({ name }) => MENU.includes(name));

/** The entry of the list that stands beside the open page, or null. */
function listBeside() {
  const area = areaEntry();
  return inTab() && roomy.matches && area && current().name === "plan-add" && area.name === "plan" ? area : null;
}

/* ---------- Focus ---------- */

const PRESSABLE = "a[href], button, input, select, textarea, summary";
const nameOf = element => element.getAttribute("aria-label") || element.textContent.trim();

/** Where the focus is, in words that still fit after the page was drawn again. */
function focusPlace(root) {
  const element = document.activeElement;
  return root.contains(element) && element.matches(PRESSABLE)
    ? { id: element.id, index: $$(PRESSABLE, root).indexOf(element), name: nameOf(element) } : null;
}

function placeFocus(root, place) {
  const all = place ? $$(PRESSABLE, root) : [];
  const found = place && (place.id ? all.find(element => element.id === place.id)
    : nameOf(all[place.index] ?? root) === place.name ? all[place.index] : all.find(element => nameOf(element) === place.name));
  const title = $("h1", root);
  title.tabIndex = -1;
  (found?.checkVisibility() ? found : title).focus({ preventScroll: true });
}

/* ---------- The Back button of the browser ---------- */

// Each visit is one step in the history of the tab, with its number as the state. The router moves first and the browser follows.

const visits = createVisits(history.state?.visit);
let steps = Promise.resolve(); // what the browser still has to do
let arrived = null; // called when the browser is where the router sent it

/** Brings the browser to the visit the router is at. isNew: a new step */
function follow(isNew = false) {
  if (!isPage()) return;
  const visit = visits.at();
  const address = inTab() ? "#" + encodeURI(addressOf(current(), areaEntry()?.name)) : "";
  steps = steps.then(async () => {
    if (isNew) return history.pushState({ visit }, "", address);
    const way = visit - (history.state?.visit ?? visit);
    if (way) await new Promise(resolve => {
      arrived = resolve;
      setTimeout(resolve, 1000); // a browser that does not move must not stop the pages
      history.go(way);
    });
    arrived = null;
    history.replaceState({ visit }, "", address);
  });
}

/** The student pressed the Back or Forward button of the browser, or the tab got another address. */
async function travel(visit) {
  const from = visits.at();
  if (visit === from) return;
  const address = location.hash.slice(1);
  // A form may ask before it is left. The browser waits at the form, or a second press would leave the tab.
  if (pages.get(current().name).view.canLeave) follow();
  if (!(await leaveCurrent())) return;
  visits.move(visit);
  const entries = visits.entries(visit);
  if (!entries) return openAddress(address);
  stack.restore(entries);
  if (placeOf(current().name) !== current().name) stack.go("home", {}, true); // the window was narrower then
  follow();
  await show(visit < from ? "back" : "forward");
}

window.addEventListener("popstate", ({ state }) => {
  if (arrived) return arrived();
  if (!current() || state?.visit == null) return; // a new address, see hashchange
  // Back closes what is open above the page first.
  if (cancelDialog() || closeMenu()) return follow();
  travel(state.visit);
});
// The popup or a page of UIU asked this tab for another page, see openInTab.
window.addEventListener("hashchange", () => {
  if (!current() || history.state?.visit != null) return;
  cancelDialog();
  const visit = visits.at() + 1;
  history.replaceState({ visit }, "");
  visits.forget(visit);
  travel(visit);
});

/* ---------- Moving ---------- */

/** Keeps what an entry needs to look the same when the student returns. */
function remember(entry) {
  entry.scroll = scroller(entry.name).scrollTop;
  entry.focus = focusPlace(section(entry.name)) ?? entry.focus;
  entry.saved = pages.get(entry.name).view.save?.();
}

async function leaveCurrent() {
  const top = current();
  if (!top) return true;
  const { view } = pages.get(top.name);
  if (view.canLeave && !(await view.canLeave())) return false;
  const list = listBeside();
  if (list) remember(list);
  top.focus = null;
  remember(top);
  view.leave?.();
  return true;
}

/** What stands after the # in a tab, so a reload opens the same page, or the part of the menu it belongs to ("plan/", "catalog/CSE 1111"). */
const addressOf = ({ name, params }, area) => area && area !== name && !isTabPage(name) ? area + "/" + (DETAIL[area] === name ? params.code ?? "" : "")
  : name + (params?.code ? "/" + params.code : "")
    + (name === "prerequisite-map" && params.guessFrom && params.guessFrom !== params.code ? "/" + params.guessFrom : "");

/** Other addresses of a page. */
const ALIASES = { calendar: "dates", "academic-calendar": "dates", "advising-sheet": "print-plan" };

/** The page of an address: "exams" or "class-edit/CSE 1111". The popup adds what a page to print should do at once: "print-exams//png". */
export function pageOf(address) {
  const [text, code, action] = decodeURIComponent(address).split("/");
  const name = ALIASES[text] ?? text;
  const extra = action && (name === "prerequisite-map" ? { guessFrom: action } : { action });
  return { name: pages.has(name) ? name : "", params: { ...(code && { code }), ...extra } };
}

/** Draws the list beside the open page, when it does not stand there already. */
async function showList(list) {
  const { view } = pages.get(list.name);
  if (drawn.get(list.name) !== list) {
    drawn.set(list.name, list);
    await view.enter(list.params, list.saved ?? null);
    scroller(list.name).scrollTop = list.scroll ?? 0;
  }
}

/** Marks the open tab and the open part of the menu. */
function markOpen() {
  const area = areaEntry()?.name;
  for (const [buttons, name, open] of [[$$("#tabs [data-tab]"), "tab", stack.tab()], [$$("#side .destinations [data-open]"), "open", area ?? stack.tab()]]) {
    for (const button of buttons) {
      if (button.dataset[name] === open) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }
}

/** Shows the page on top. direction: "forward", "back" or "" for no movement */
async function show(direction) {
  const entry = current();
  const element = section(entry.name);
  const list = listBeside();
  const visible = [element, list && section(list.name)];
  for (const { section: name } of pages.values()) $(`[data-view="${name}"]`).hidden = !visible.includes($(`[data-view="${name}"]`));
  // The markup of a hidden page loses its place, so it is drawn again.
  for (const name of drawn.keys()) if (section(name).hidden) drawn.delete(name);
  $("#views").classList.toggle("with-drawer", list?.name === "plan");
  markOpen();
  element.classList.remove("is-entering", "is-back");
  if (direction) {
    void element.offsetWidth;
    element.classList.add("is-entering", ...(direction === "back" ? ["is-back"] : []));
    element.addEventListener("animationend", () => element.classList.remove("is-entering", "is-back"), { once: true });
  }
  drawn.set(entry.name, entry);
  await pages.get(entry.name).view.enter(entry.params, entry.saved ?? null);
  if (list && current() === entry) await showList(list);
  if (current() !== entry) return; // the page sent the student on, for example because its course is gone
  scroller(entry.name).scrollTop = entry.scroll ?? 0;
  // Opened for one part of the page, such as the exam of a course.
  if (entry.scroll == null && entry.params?.at) $(entry.params.at, element)?.scrollIntoView();
  const wanted = !entry.focus && pages.get(entry.name).view.focus?.(entry.params);
  if (wanted) wanted.focus();
  else placeFocus(element, entry.focus);
}

/** Leaves the popup for a page that needs a browser tab. Returns false when the page can open here. */
function leavePopup(name, params) {
  if (inTab() || name === "prerequisite-map" || !isTabPage(name)) return false;
  openInTab(addressOf({ name, params }) + (params.action ? (params.code ? "/" : "//") + params.action : "")).then(() => window.close());
  return true;
}

/** Opens a page on top of the current one, or in its place. A tab opens at its first page. */
export async function go(page, params = {}, { replace = false } = {}) {
  const name = placeOf(page);
  if (leavePopup(name, params) || !(await leaveCurrent())) return false;
  stack.go(name, params, replace);
  follow(visits.add(stack.entries(), replace));
  await show(isTab(name) ? "" : "forward");
  return true;
}

/** Opens a page from a list. It takes the place of what was opened from that list before. */
export async function goFrom(list, name, params = {}) {
  if (!(await leaveCurrent())) return false;
  stack.backTo(list);
  stack.go(name, params);
  follow(visits.add(stack.entries()));
  await show("forward");
  return true;
}

/** Opens a page that every header leads to. When it is open below this one, the student returns to it. */
export async function goOnce(name) {
  if (!stack.entries().some(entry => entry.name === name)) return go(name);
  if (!(await leaveCurrent())) return false;
  stack.backTo(name);
  visits.back(stack.entries());
  follow();
  await show("back");
  return true;
}

/** Puts a page on the stack with the pages above it below. */
function stackUp(page, params) {
  const name = placeOf(page);
  const chain = [[name, params]];
  for (let page = name; !isTab(page) && pages.get(page).parent; page = pages.get(page).parent) chain.unshift([pages.get(page).parent]);
  // Direct links must reconstruct the page that Back will reveal.
  if (params.code && DETAIL[name]) chain.splice(-1, 1, [name], [DETAIL[name], params]);
  if (name === "prerequisite-map") chain.splice(-1, 0, ["course", params]);
  stack.open(chain);
}

/** Opens a page from outside, for example from a notification: Back then leads to the page above it. */
export async function open(name, params = {}) {
  if (leavePopup(name, params) || !(await leaveCurrent())) return;
  stackUp(name, params);
  follow(visits.add(stack.entries()));
  await show("");
}

/** Opens the page of an address, or Home. */
async function openAddress(address) {
  const { name, params } = pageOf(address);
  stackUp(name || "home", params);
  visits.add(stack.entries(), true);
  follow();
  await show("");
}

/** Opens the page with the result of a job. The pages of the job, which stand below that page in PAGES, are gone from the way back. */
export async function finish(name, params = {}) {
  if (leavePopup(name, params) || !(await leaveCurrent())) return;
  const isStep = page => {
    for (let above = pages.get(page).parent; above; above = pages.get(above).parent) if (above === name) return true;
    return false;
  };
  stackUp(name, params);
  follow(visits.finish(stack.entries(), isStep));
  await show("");
}

/** Returns to the previous page. `params` replaces that page's parameters and starts it fresh. */
export async function back(params = null) {
  if (stack.entries().length < 2) return false;
  if (!(await leaveCurrent())) return false;
  stack.back();
  if (params) Object.assign(current(), { params, saved: null, scroll: null, focus: null });
  visits.back(stack.entries());
  follow();
  await show("back");
  return true;
}

/** Updates the parameters of an open page (e.g. a changed filter) without navigating. */
export function setParams(name, params) {
  const entry = stack.entries().findLast(item => item.name === name);
  if (entry) entry.params = { ...entry.params, ...params };
}

/** Draws the open page again. When the pressed button is gone afterwards, the focus goes to the one in its place, or to the title. */
export function refresh(keys) {
  const top = current();
  if (!top) return;
  for (const { name } of [top, listBeside()].filter(Boolean)) {
    const root = section(name);
    const pressed = document.activeElement;
    const place = focusPlace(root);
    pages.get(name).view.refresh?.(keys);
    if (place && current() === top && !pressed.checkVisibility()) placeFocus(root, place);
  }
}

/** Escape: let the page handle it (close a menu, clear a search), otherwise go back. */
export function escape() {
  const top = current();
  if (!top) return;
  const list = listBeside();
  if (list && section(list.name).contains(document.activeElement) && pages.get(list.name).view.escape?.()) return;
  if (pages.get(top.name).view.escape?.()) return;
  // Escape is the Back button. In a wide tab, the pages of the menu have none.
  if ($("[data-back]", section(top.name))?.checkVisibility()) back();
}

wide.addEventListener("change", () => {
  if (!current() || !(isWide() || isPhone())) return;
  if (placeOf(current().name) !== current().name) return go("home", {}, { replace: true });
  markOpen();
  refresh(new Set());
});
// A window that gets wider or narrower: the page moves beside its list, or takes the whole place.
roomy.addEventListener("change", () => {
  if (!inTab() || !current() || current().name !== "plan-add") return;
  remember(current());
  follow();
  show("");
});
