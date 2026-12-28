// What the pages about planning say about a course, and the row of a course to plan from.
import { offeringStatus } from "../../shared/curriculum.js";
import { courseChecks } from "../../shared/plan-page.js";
import { examOverlap } from "../../shared/plan.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { h } from "../dom.js";
import { go } from "../router.js";
import { openOf, state, statusOf } from "../store.js";
import { courseCopy } from "./course-copy.js";

/** The student's department has a full list for the planned trimester, and the course is not in it. */
function isUnlisted(code) {
  const term = plannedTerm(state.plan.term);
  const offering = state.offerings[state.profile.program];
  return offering?.term === term && offeringStatus(offering, code, term)?.listed === false;
}

/** What courseChecks needs to know about a course. unlisted: false where the list of offered courses is not asked */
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

/** A course to plan from: its name, code and facts, at its end what to check, and the button. */
export function choiceRow(code, { query = "", status = [], tags = [], checks = [], button = null } = {}) {
  const text = courseCopy(code, { query, status, tags });
  return h("li", { class: "plan-row" },
    state.catalog[code] ? h("button", { type: "button", class: "row-copy", onclick: () => go("course", { code }) }, text) : h("div", { class: "row-copy" }, text),
    checks.length ? h("div", { class: "plan-status" }, checks) : null,
    button);
}
