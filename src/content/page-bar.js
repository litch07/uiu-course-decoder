// The strip the extension puts above a table on UIU's pages: an icon, one or two sentences and up to three buttons.
// What it says after a press comes from page-save.js, worked out in the background worker, so nothing saved is handed to the page.
import { guideUrl } from "../shared/guide.js";
import { MESSAGES } from "../shared/storage.js";
import { settings } from "./state.js";

const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  done: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "m8 12.4 2.7 2.7 5.3-5.7"],
  warning: ["M12 3.6 2.6 20h18.8L12 3.6", "M12 10v4.4", "M12 17.2v.1"]
};
const again = act => [{ label: "Try again", act, main: true }];
const reload = [{ label: "Reload page", act: { reload: true }, main: true }];
const UPDATED = { kind: "warning", title: "", text: "The extension was updated.", buttons: reload };
const UNDONE = {
  classes: "Undone. Your classes are as they were before.", plan: "Undone. Your plan is as it was before.",
  results: "Undone. Your results are as they were before.", exams: "Undone. Your exams are as they were before."
};
/** For a page where the table is there no more, or has nothing to save. text: "No classes found here." */
export const notFound = text => ({ kind: "warning", title: text, text: "The page may still be loading.",
  buttons: [{ label: "Help", act: { help: true }, main: false }, ...reload] });

export function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** The warning sign or the green tick. Its color is the text color of its place. */
export function sign(kind) {
  const svg = document.createElementNS(SVG, "svg");
  for (const [name, value] of Object.entries({ viewBox: "0 0 24 24", "aria-hidden": "true", class: "cce-sign" })) svg.setAttribute(name, value);
  svg.append(...ICONS[kind].map(d => {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    return path;
  }));
  return svg;
}

/** Only while the extension runs: after an update this script can not ask for its files any more. */
function appIcon() {
  const image = document.createElement("img");
  image.src = chrome.runtime.getURL("icons/icon48.png");
  image.alt = "";
  return image;
}

export function textButton(label, run, main = false) {
  const button = element("button", "cce-strip-button" + (main ? " is-main" : ""), label);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
}

/** An empty strip. Its text is a status line, so screen readers hear what a press did. */
export function buildStrip(id) {
  const bar = element("div", "cce-strip");
  bar.id = id;
  bar.dataset.cceTheme = settings.theme;
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "UIU Course Code Decoder");
  bar.tabIndex = -1;
  const text = element("span", "cce-strip-text");
  text.setAttribute("role", "status");
  bar.append(element("span", "cce-strip-icon"), text, element("span", "cce-strip-buttons"));
  return bar;
}

/** Only the extension's strips follow its theme preference. */
export function refreshStripTheme() {
  for (const bar of document.querySelectorAll(".cce-strip[data-cce-theme]")) bar.dataset.cceTheme = settings.theme;
}

/** kind: "done", "warning" or "app" for the icon; nodes: the text, as elements and strings; buttons: elements */
export function fillStrip(bar, kind, nodes, buttons) {
  const [icon, text, place] = bar.children;
  const hadFocus = bar.contains(document.activeElement);
  if (bar.dataset.kind !== kind) {
    icon.replaceChildren(kind === "app" ? appIcon() : sign(kind));
    bar.dataset.kind = kind;
  }
  text.replaceChildren(...nodes);
  place.replaceChildren(...buttons);
  // The pressed button is gone. The strip itself takes the focus, so a second Enter presses nothing.
  if (hadFocus) bar.focus({ preventScroll: true });
}

/** Strips with buttons that save: id -> { bar, options, shown, isFirst }. Bars left by an older copy of this script are not in it. */
const placed = new Map();
const placing = new Map();

export function removeStrip(id) {
  placing.delete(id);
  placed.delete(id);
  document.getElementById(id)?.remove();
}

function show(entry, strip, isFirst = false) {
  entry.shown = strip;
  entry.isFirst = isFirst;
  const { kind, title, text, buttons } = strip;
  const strong = title ? [element("strong", "", title)] : [];
  const nodes = (kind === "start" ? [text, ...strong] : [...strong, text]).filter(Boolean);
  fillStrip(entry.bar, ICONS[kind] ? kind : "app",
    nodes.flatMap((node, index) => index ? [" ", node] : [node]), buttons.map(({ label, act, main }) => textButton(label, () => press(entry, act), main)));
}

const send = message => chrome.runtime.sendMessage(message);

/** Does what a button stands for and returns the strip to show, or null to leave it as it is. */
async function run({ options, shown }, act) {
  if ("show" in act) return act.show ?? options.start();
  if (act.open) return void await send({ type: MESSAGES.openView, view: act.open });
  if (act.undo) {
    const response = await send({ type: MESSAGES.undoSave, id: act.undo });
    const { buttons } = await options.start();
    if (response?.ok) return { kind: "same", title: "", text: UNDONE[options.what], buttons };
    if (response?.changed) return { ...shown, title: "", text: "Not undone, because something was changed after saving.", buttons: shown.buttons.filter(button => !button.act.undo) };
    throw new Error("Undo failed");
  }
  if (act.review) {
    await options.review();
    return options.start();
  }
  return options.run(act);
}

async function press(entry, act) {
  if (entry.busy) return;
  if (act.reload) return location.reload();
  if (act.help) return void window.open(guideUrl(entry.options.what, "problems"), "_blank", "noopener");
  entry.busy = true;
  entry.bar.setAttribute("aria-busy", "true");
  let next;
  try { next = await run(entry, act); }
  catch { next = { kind: "warning", title: "Could not save.", text: "Nothing was changed.", buttons: again(act) }; }
  if (!chrome.runtime?.id) next = UPDATED;
  entry.busy = false;
  entry.bar.removeAttribute("aria-busy");
  if (next) show(entry, next, act.show === null || !!act.review);
}

/**
 * Puts a strip above the table that options.find returns. Safe to call again: one that is still in front of its table stays.
 * options: { find: () => table or null, start: async () => the first strip, run: async act => the strip after a press,
 *            review: async () => keeps the page for the review page and opens it, what: "classes" | "plan" | "results" | "exams" }
 */
export async function placeStrip(id, options) {
  const table = options.find();
  const entry = placed.get(id);
  if (entry?.bar.isConnected && table && entry.bar.nextElementSibling === table) return;
  if (!table) return removeStrip(id);
  if (placing.has(id)) return;
  const turn = Symbol(id);
  placing.set(id, turn);
  let first = null;
  try { first = await options.start(); } catch { /* the extension was updated */ }
  if (placing.get(id) !== turn) return; // removed in the meantime
  removeStrip(id);
  const place = options.find();
  if (!first || !place) return;
  const next = { bar: buildStrip(id), options, busy: false };
  placed.set(id, next);
  show(next, first, true);
  place.before(next.bar);
}

/** Call when saved data changed: the first strip follows it, and Undo goes away once it would erase something newer. */
export async function refreshStrips() {
  for (const entry of placed.values()) {
    if (entry.busy) continue;
    const { shown, isFirst, options } = entry;
    const id = shown.buttons.find(({ act }) => act.undo)?.act.undo;
    try {
      const next = isFirst ? await options.start()
        : id && !(await send({ type: MESSAGES.canUndo, id }))?.ok ? { ...shown, buttons: shown.buttons.filter(({ act }) => !act.undo) } : shown;
      if (entry.shown === shown && !entry.busy && JSON.stringify(next) !== JSON.stringify(shown)) show(entry, next, isFirst);
    } catch { return; } // the extension was updated
  }
}
