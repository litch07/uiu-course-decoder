// Navigation stack. Each entry remembers its scroll position and view state,
// so Back returns to exactly what the student left.
import { $ } from "./dom.js";

const views = new Map();
const stack = [];

/** view: { enter(params, saved), leave?(), save?() -> state, canLeave?() -> Promise<boolean>, refresh?(keys), escape?() -> boolean } */
export function register(name, view) {
  views.set(name, view);
}

export const has = name => views.has(name);

const section = name => $(`[data-view="${name}"]`);
const body = name => section(name)?.querySelector(".body");

export const current = () => stack.at(-1);
export const depth = () => stack.length;

function show(entry, direction) {
  for (const [name] of views) section(name).hidden = name !== entry.name;
  const element = section(entry.name);
  element.classList.remove("is-entering", "is-back");
  if (direction) {
    void element.offsetWidth;
    element.classList.add("is-entering", ...(direction === "back" ? ["is-back"] : []));
    element.addEventListener("animationend", () => element.classList.remove("is-entering", "is-back"), { once: true });
  }
}

async function leaveCurrent() {
  const top = current();
  if (!top) return true;
  const view = views.get(top.name);
  if (view.canLeave && !(await view.canLeave())) return false;
  top.scroll = body(top.name)?.scrollTop ?? 0;
  top.saved = view.save?.();
  view.leave?.();
  return true;
}

/** Opens a view on top of the current one. `root` clears the stack first. */
export async function go(name, params = {}, { root = false, replace = false } = {}) {
  if (!(await leaveCurrent())) return false;
  if (root) stack.length = 0;
  else if (replace) stack.pop();
  const entry = { name, params };
  stack.push(entry);
  show(entry, stack.length > 1 && !root ? "forward" : null);
  await views.get(name).enter(params, null);
  const scroller = body(name);
  if (scroller) scroller.scrollTop = 0;
  return true;
}

/** Returns to the previous view. `params` replaces that view's parameters and starts it fresh. */
export async function back(params = null) {
  if (stack.length < 2) return false;
  if (!(await leaveCurrent())) return false;
  stack.pop();
  const entry = current();
  if (params) Object.assign(entry, { params, saved: null, scroll: 0 });
  show(entry, "back");
  await views.get(entry.name).enter(entry.params, entry.saved ?? null);
  const scroller = body(entry.name);
  if (scroller) scroller.scrollTop = entry.scroll ?? 0;
  return true;
}

/** Updates the parameters of the visible entry (e.g. a renamed search) without navigating. */
export function setParams(params) {
  if (current()) current().params = { ...current().params, ...params };
}

export function refresh(keys) {
  const top = current();
  if (top) views.get(top.name).refresh?.(keys);
}

/** Escape: let the view handle it (close a menu, cancel an edit), otherwise go back. */
export function escape() {
  const top = current();
  if (!top) return;
  if (views.get(top.name).escape?.()) return;
  back();
}

/** Entries below the visible one, e.g. to find where a roadmap started. */
export const entries = () => stack.slice();
