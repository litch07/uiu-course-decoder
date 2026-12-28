// Closed groups of rows that stay as the student left them when the page is drawn again.
import { $$, h, icon } from "../dom.js";

/** A closed group. key: its name between two drawings. body: its rows, or a function that makes them when the group is opened */
export function fold(key, title, count, ...body) {
  const rows = h("div", { class: "rows" });
  const [make] = body;
  const fill = () => { if (!rows.childNodes.length) rows.append(...make()); };
  const group = h("details", { class: "fold", dataset: { fold: key } },
    h("summary", { onclick: typeof make === "function" && fill }, h("span", { text: title }), h("span", { class: "count", text: String(count) }), icon("expand")), rows);
  if (typeof make === "function") fills.set(group, fill);
  else rows.append(...body.flat().filter(Boolean));
  return group;
}

const fills = new WeakMap();

/** Opens or closes a group. Its rows are there at once, so the page can move to them. */
export function setOpen(group, open) {
  if (open) fills.get(group)?.();
  group.open = open;
}

/** Draws the parts of a box again and keeps every group as the student left it. wanted: the open groups to start with, or null */
export function drawFolds(box, nodes, wanted = null) {
  const before = new Map($$("details", box).map(item => [item.dataset.fold, item.open]));
  box.replaceChildren(...nodes.filter(Boolean));
  for (const item of $$("details", box)) setOpen(item, wanted ? wanted.includes(item.dataset.fold) : before.get(item.dataset.fold) ?? item.open);
}
export const openFolds = box => $$("details[open]", box).map(item => item.dataset.fold);
