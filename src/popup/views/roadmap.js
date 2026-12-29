// The prerequisite map on a course page: every course to pass first, in steps, and every course that needs this one.
import { auditCatalog, overrideIssues, prerequisiteCodes, prerequisiteGraph } from "../../shared/catalog.js";
import { mapSteps, mapSummary, needs, nextCourses } from "../../shared/course-page.js";
import { programCourses } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { hasRecord, stateLabel } from "../../shared/record.js";
import { joined, plural } from "../../shared/words.js";
import { $, h } from "../dom.js";
import { state } from "../store.js";
import { courseRow, curriculumFor } from "./course.js";

/** Every course before this one in steps, and every course that needs it. Closed, it says how many. */
export function renderMap(code, guessFrom) {
  const graph = prerequisiteGraph(state.catalog, curriculumFor(guessFrom));
  const rules = graph.catalog[code];
  const { rows: direct, notes } = needs(rules, hasRecord(state.record) ? state.states : null, state.completed);
  const unlocks = graph.unlocks(code);
  const before = graph.chain(code).levels.reduce((sum, level) => sum + level.codes.length, 0);
  const open = !$("#courseMap").hidden;
  $("#mapBtn").setAttribute("aria-expanded", String(open));
  $("#mapBtnText").textContent = open ? "Hide prerequisite map" : "View prerequisite map";
  $("#mapSummary").hidden = open;
  $("#mapSummary").textContent = mapSummary(before, unlocks.length, direct.filter(row => row.state === "Not completed").length);
  if (!open) return;

  const stateOf = target => direct.find(row => row.code === target)?.state || (state.states[target] ? stateLabel(state.states[target]) : "");
  const row = (target, note) => courseRow(target, { note, start: guessFrom, state: stateOf(target) });
  const steps = mapSteps(graph.stages(code), direct.map(item => item.code), target => graph.catalog[target] ? prerequisiteCodes(graph.catalog[target]) : []);
  $("#needsRows").replaceChildren(...steps.flatMap(step => [
    step.title ? h("h3", { class: "list-head", text: step.title }) : null,
    step.unresolved ? h("p", { class: "list-note is-warning", text: "They have no order. Check them with your department before you plan." }) : null,
    ...step.rows.map(item => row(item.code, item.note))
  ]).filter(Boolean), ...notes.map(text => h("p", { class: "list-note", text })));
  $("#mapBeforeCount").textContent = before ? plural(before, "course") : "None";

  const program = state.programs[state.profile.program];
  $("#unlockRows").replaceChildren(...nextCourses(unlocks, program ? programCourses(program, state.major) : new Set()).map(target => {
    const others = prerequisiteCodes(graph.catalog[target]).filter(item => item !== code);
    return row(target, others.length ? "Also requires " + joined(others) : "");
  }), ...(unlocks.length ? [] : [h("p", { class: "list-note", text: "Not a prerequisite for any other course." })]));
  $("#mapAfterCount").textContent = unlocks.length ? plural(unlocks.length, "course") : "None";

  const reachable = new Set([code, ...graph.chain(code).levels.flatMap(level => level.codes)]);
  const issues = [...auditCatalog(state.catalog, graph.curriculum), ...overrideIssues(state.layers.shared, state.layers.user)]
    .filter(issue => reachable.has(issue.code)).map(issue => issue.message);
  $("#mapWarnings").replaceChildren(...[...new Set(issues)].map(text => h("p", { class: "note is-warning", text })));
  $("#mapProgram").textContent = `By the rules of ${PROGRAM_LABELS[graph.curriculum] || graph.curriculum}.`
    + (state.profile.program ? "" : " Choose your program in Settings to see its own rules.");
}
