// The courses of a program as closed groups, for the catalog and for ticking courses.
import { h, icon } from "../dom.js";
import { state } from "../store.js";
import { fold, setOpen } from "../ui/folds.js";

/** Opens the group a place in a trimester is filled from. */
function openGroup(event, key) {
  const group = [...event.target.closest(".page-parts").children].find(item => item.dataset.fold === key);
  if (!group) return;
  setOpen(group, true);
  group.querySelector("summary").focus({ preventScroll: true });
  group.scrollIntoView({ block: "start" });
}

const note = text => text && h("p", { class: "list-note", text });

/** group: see programGroups. row(code) makes the row of a course in the catalog. */
export const groupFold = (group, row) => fold(group.key, group.title, group.count, () => [
  note(group.note),
  ...group.parts.flatMap(part => [
    part.title && h("h3", { class: "list-head", text: part.title }), note(part.note),
    ...part.codes.map(code => state.catalog[code] ? row(code) : note(code + " is not in the course catalog."))
  ]),
  ...group.picks.map(({ category, text }) => h("button", { type: "button", class: "row", onclick: event => openGroup(event, category) },
    h("span", { class: "row-copy" }, h("strong", { text })), icon("chevron-line", "chevron")))
].filter(Boolean));
