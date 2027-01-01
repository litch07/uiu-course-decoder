// The parts that stand beside a form in a wide browser tab. Elsewhere they are hidden, see .beside in base.css.
import { importFacts, savedNow } from "../../shared/beside.js";
import { h, icon } from "../dom.js";
import { go } from "../router.js";
import { state } from "../store.js";
import { courseText } from "./course-copy.js";

const rowParts = ({ code, title, text, meta, copy }) => [copy ? courseText(code, copy) : h("span", { class: "row-copy" }, h("strong", { text: title }), text ? h("span", { text }) : null),
  meta ? h("span", { class: "meta", text: meta }) : null];

/** A heading, one line about it, and a card with rows: [{ title, text?, meta?, onclick? }], or { code, copy } for a course, see courseCopy */
export function fillList(section, title, line, rows) {
  section.replaceChildren(...[
    h("h2", { text: title }), line && h("p", { class: "hint", text: line }),
    rows.length > 0 && h("div", { class: "card rows" }, rows.map(row => row.onclick
      ? h("button", { type: "button", class: "row", onclick: row.onclick }, ...rowParts(row), icon("chevron-line", "chevron"))
      : h("div", { class: "row" }, ...rowParts(row))))
  ].filter(Boolean));
}

const savedData = () => ({ ...state, program: state.programs[state.profile.program] });

/** Where an import comes from, what is saved now and that it can be undone: the rows of a dl */
export const factRows = (kind, source) => importFacts(kind, source, savedData()).map(([name, value]) => h("div", {}, h("dt", { text: name }), h("dd", { text: value })));
export const showFacts = (list, kind, source) => list.replaceChildren(...factRows(kind, source));

/** What the student has now, beside the page that saves it again. kind: "classes", "plan", "results" or "exams" */
export function showSaved(section, kind) {
  const { text, rows } = savedNow(kind, savedData());
  fillList(section, "Saved now", text, rows.map(row => ({ ...row, ...(row.code ? { copy: { name: row.text, status: row.status, credits: row.credits } } : {}), onclick: state.catalog[row.code] ? () => go("course", { code: row.code }) : null })));
}
