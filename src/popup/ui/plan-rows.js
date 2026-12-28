// What the pages about planning say about a course, and the cells of their tables.
import { normalizeCourse } from "../../shared/catalog.js";
import { offeringStatus } from "../../shared/curriculum.js";
import { courseChecks } from "../../shared/plan-page.js";
import { usualExamText } from "../../shared/exam-page.js";
import { examOverlap } from "../../shared/plan.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { h } from "../dom.js";
import { go } from "../router.js";
import { courseName, openOf, state, statusOf } from "../store.js";
import { courseCopy } from "./course-copy.js";

/** The student's department has a full list for the planned trimester, and the course is not in it. */
function isUnlisted(code) {
  const term = plannedTerm(state.plan.term);
  const offering = state.offerings[state.profile.program];
  return offering?.term === term && offeringStatus(offering, code, term)?.listed === false;
}

/** What courseChecks needs to know about a course. unlisted: false where the page has a column for it */
function facts(code, { unlisted = true } = {}) {
  const { conflicts = [], others = [] } = examOverlap(code, state.draft, state.catalog) ?? {};
  return { clash: conflicts, sameDay: others.filter(other => !conflicts.includes(other)), own: state.states[code], open: openOf(code), status: statusOf(code),
    notIn: unlisted && isUnlisted(code) ? termName(plannedTerm(state.plan.term)) : "" };
}

/** A course code never breaks into two lines. */
export const lineNode = ({ kind, text }) => h("span", { class: "line" + (kind ? " is-" + kind : ""), text: text.replace(/\b([A-Z]{2,5}) (?=\d)/g, "$1\u00a0") });

/** Everything to check about a course. */
export const checksOf = (code, options) => courseChecks(facts(code, options));

/** The same as lines. */
export const checkLines = (code, options) => checksOf(code, options).map(lineNode);

/** A cell of a table with courses. The roles stay when a narrow window shows the cells below each other. label: the name of the column there */
export const cell = (label, ...content) => h("td", { role: "cell", ...(label ? { "data-label": label } : {}) }, ...content);

/** The first cells of a course: its name and code, the credits and the usual exam. tag: stands beside the name; place: a cell after the name */
export function courseCells(code, tag = null, { name = courseName(code), credits = normalizeCourse(state.catalog[code]).credits, place = null } = {}) {
  const known = !!state.catalog[code];
  const text = courseCopy(code, { name, credits: false, tags: tag ? [tag] : [] });
  return [
    cell("", known ? h("button", { type: "button", class: "row-copy", onclick: () => go("course", { code }) }, text) : h("div", { class: "row-copy" }, text)),
    place,
    cell("Credits", String(credits ?? "Not listed")),
    cell("Usual exam", known ? usualExamText(state.catalog[code]).replace("Exam time not", "Not").replace("Slot ", "Slot\u00a0") : "Not listed")
  ];
}
