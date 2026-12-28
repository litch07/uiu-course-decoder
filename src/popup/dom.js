// Small DOM helpers. Text always goes in through textContent, never innerHTML.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/**
 * h("button", { class: "btn", text: "Save", type: "button", onclick }, child, ...)
 * Keys starting with "on" become listeners, "class"/"text"/"dataset" are special, the rest are attributes.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === "class") element.className = value;
    else if (key === "text") element.textContent = value;
    else if (key === "dataset") Object.assign(element.dataset, value);
    else if (key.startsWith("on")) element.addEventListener(key.slice(2), value);
    else element.setAttribute(key, value === true ? "" : value);
  }
  element.append(...children.flat().filter(child => child != null && child !== false));
  return element;
}

const SVG = "http://www.w3.org/2000/svg";

/** An icon from the sprite in popup.html. */
export function icon(name, className = "") {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", ("icon " + className).trim());
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

/** Swaps the sprite symbol shown by an existing icon. */
export function setIcon(svg, name) {
  svg?.querySelector("use")?.setAttribute("href", "#i-" + name);
}

export { plural } from "../shared/words.js";

/**
 * Text with the search match wrapped in <mark>. Course codes match without spaces
 * ("cse22" marks "CSE 22"); names mark every occurrence.
 */
export function highlight(text, query, { compact = false } = {}) {
  const fragment = document.createDocumentFragment();
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) { fragment.append(text); return fragment; }
  const ranges = [];
  if (compact) {
    const positions = [];
    let squeezed = "";
    [...text].forEach((char, index) => { if (!/\s/.test(char)) { positions.push(index); squeezed += char.toLowerCase(); } });
    const target = needle.replace(/\s+/g, "");
    const start = target ? squeezed.indexOf(target) : -1;
    if (start >= 0) ranges.push([positions[start], positions[start + target.length - 1] + 1]);
  } else {
    const lower = text.toLowerCase();
    for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + needle.length)) {
      ranges.push([at, at + needle.length]);
    }
  }
  let cursor = 0;
  for (const [start, end] of ranges) {
    fragment.append(text.slice(cursor, start), h("mark", { text: text.slice(start, end) }));
    cursor = end;
  }
  fragment.append(text.slice(cursor));
  return fragment;
}

/** Reads a message to screen reader users. */
export function announce(text) {
  const region = $("#announcer");
  if (!region) return;
  region.textContent = "";
  requestAnimationFrame(() => { region.textContent = text; });
}

/** Opens a file dialog. Firefox closes the popup when that happens, so there the view opens in a tab first. view: "classes-pdf" */
export function pickFile(input, view) {
  const popup = !document.documentElement.classList.contains("in-tab");
  if (popup && location.protocol === "moz-extension:") chrome.tabs.create({ url: location.pathname + "#" + view });
  else input.click();
}

/** Takes a file that is dropped on `zone`. */
export function dropFile(zone, onFile) {
  for (const type of ["dragenter", "dragover"]) zone.addEventListener(type, event => { event.preventDefault(); zone.classList.add("is-over"); });
  for (const type of ["dragleave", "drop"]) zone.addEventListener(type, () => zone.classList.remove("is-over"));
  zone.addEventListener("drop", event => { event.preventDefault(); onFile(event.dataTransfer.files[0]); });
}

/** Moves focus between sibling options with the arrow keys (radio groups, tabs, filters). */
export function arrowKeys(container, selector, onPick) {
  container.addEventListener("keydown", event => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: "first", End: "last" };
    if (!(event.key in keys)) return;
    const items = $$(selector, container).filter(item => !item.disabled && !item.hidden);
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const step = keys[event.key];
    const next = step === "first" ? items[0] : step === "last" ? items.at(-1) : items[(index + step + items.length) % items.length];
    next.focus();
    onPick?.(next);
  });
}
