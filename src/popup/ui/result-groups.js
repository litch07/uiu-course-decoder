// The groups of courses on the review pages and in Results by trimester: each opens and closes, and a trimester ends with its GPA and CGPA.
import { h, icon, plural } from "../dom.js";
import { courseText } from "./course-copy.js";

/** state: what happens to it, such as "Kept"; for a result of a trimester, how it went. grade and point: only of results. onclick: the row opens something */
function courseRow({ code, detail = "", name, lines, credits, state: word, grade, point, onclick }) {
  const isResult = grade !== undefined;
  return h(onclick ? "button" : "div", { class: "row", ...(onclick && { type: "button", onclick }) },
    courseText(code, { name, credits: /credit/i.test(detail) ? false : credits, status: [detail, isResult && word !== "Removed" && word], lines }),
    isResult && grade ? h("span", { class: "row-end review-grade" }, h("strong", {}, h("span", { class: "sr-only", text: "Grade " }), grade), point != null && h("span", { text: `Point ${point.toFixed(2)}` })) : null,
    word && (!isResult || word === "Removed") ? h("span", { class: "tag", text: word }) : null);
}

const group = ({ title, rows, totals = [], status, running }) => h("details", { class: "flow-group", dataset: { group: title } },
  h("summary", { class: "flow-band" }, h("span", { text: title }), countLine({ rows, status, running }), icon("expand")),
  h("div", { class: "rows" }, rows.map(courseRow)),
  totals.length ? h("p", { class: "flow-totals" }, totals.map(({ label, value }) => h("span", {}, label + " ", h("strong", { text: value })))) : null);

/** How many courses; for a recorded trimester, first its status (GPA, or Running) */
const countLine = ({ rows, status, running }) => status
  ? h("span", { class: "count" }, h("span", { class: running ? "is-now" : "", text: status }), " · " + plural(rows.length, "course"))
  : h("span", { class: "count", text: String(rows.length) });

/** Draws groups of { title, closed, rows, totals?, status?, running? }. A group stays as the student left it. */
export function drawGroups(box, groups) {
  const before = new Map([...box.querySelectorAll("details")].map(fold => [fold.dataset.group, fold.open]));
  box.replaceChildren(...groups.map(group));
  box.querySelectorAll("details").forEach((fold, index) => { fold.open = before.get(fold.dataset.group) ?? (!groups[index].closed || groups.length === 1); });
}
