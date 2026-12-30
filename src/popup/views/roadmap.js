// The dedicated prerequisite map: every course to pass first, in steps, and every course that needs this one.
import { courseCode, auditCatalog, overrideIssues, prerequisiteCodes, prerequisiteGraph } from "../../shared/catalog.js";
import { mapSteps, mapSummary, needs, nextCourses } from "../../shared/course-page.js";
import { programCourses } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { hasRecord, stateLabel } from "../../shared/record.js";
import { joined, plural } from "../../shared/words.js";
import { openInTab } from "../../shared/tab-pages.js";
import { $, h } from "../dom.js";
import { back, isPage } from "../router.js";
import { state, courseName } from "../store.js";
import { courseRow, curriculumFor } from "./course.js";

/** Compute the same graph for the course summary and the full map. */
export function renderMap(code, guessFrom, full = false) {
  const graph = prerequisiteGraph(state.catalog, curriculumFor(guessFrom));
  const rules = graph.catalog[code];
  const { rows: direct, notes } = needs(rules, hasRecord(state.record) ? state.states : null, state.completed);
  const unlocks = graph.unlocks(code);
  const { levels } = graph.chain(code);
  const before = levels.reduce((sum, level) => sum + level.codes.length, 0);
  if (!full) {
    $("#mapSummary").textContent = mapSummary(before, unlocks.length, direct.filter(row => row.state === "Not completed").length);
    return;
  }
  $("#mapCourseCode").textContent = code;
  $("#mapCourseName").textContent = courseName(code) || "Selected course";

  const stateOf = target => direct.find(row => row.code === target)?.state || (state.states[target] ? stateLabel(state.states[target]) : "");
  const row = (target, note) => courseRow(target, { note, start: guessFrom, state: stateOf(target) });
  const steps = mapSteps(graph.stages(code), direct.map(item => item.code), target => graph.catalog[target] ? prerequisiteCodes(graph.catalog[target]) : []);
  $("#needsRows").replaceChildren(...steps.map(step => h("section", { class: "map-stage" },
    h("h3", { text: step.title || "Direct prerequisites" }),
    step.unresolved && h("p", { class: "list-note is-warning", text: "Check the order with your department before planning." }),
    h("div", { class: "map-nodes" }, step.rows.map(item => row(item.code, item.note))))),
    ...notes.map(text => h("p", { class: "list-note", text })),
    ...(!steps.length && !notes.length ? [h("p", { class: "list-note", text: "No prerequisites listed." })] : []));
  $("#mapBeforeCount").textContent = before ? plural(before, "course") : "None";

  const program = state.programs[state.profile.program];
  $("#unlockRows").replaceChildren(...nextCourses(unlocks, program ? programCourses(program, state.major) : new Set()).map(target => {
    const others = prerequisiteCodes(graph.catalog[target]).filter(item => item !== code);
    return row(target, others.length ? "Also requires " + joined(others) : "");
  }), ...(unlocks.length ? [] : [h("p", { class: "list-note", text: "Not a prerequisite for any other course." })]));
  $("#mapAfterCount").textContent = unlocks.length ? plural(unlocks.length, "course") : "None";

  const reachable = new Set([code, ...levels.flatMap(level => level.codes)]);
  const issues = [...auditCatalog(state.catalog, graph.curriculum), ...overrideIssues(state.layers.shared, state.layers.user)]
    .filter(issue => reachable.has(issue.code)).map(issue => issue.message);
  $("#mapWarnings").replaceChildren(...[...new Set(issues)].map(text => h("p", { class: "note is-warning", text })));
  $("#mapProgram").textContent = `${code} · ${courseName(code) || "Selected course"} · ${PROGRAM_LABELS[graph.curriculum] || graph.curriculum}`
    + (state.profile.program ? "" : " — Choose your program in Settings to see its own rules.");
}

let target, start;

export const prerequisiteMap = {
  enter(params, saved) {
    target = courseCode(params.code);
    start = params.guessFrom || target;
    if (!state.catalog[target]) return back();
    $("#mapTabAction").hidden = isPage();
    $("#mapBefore").open = saved?.before ?? true;
    $("#mapAfter").open = saved?.after ?? true;
    renderMap(target, start, true);
  },
  save: () => ({ before: $("#mapBefore").open, after: $("#mapAfter").open }),
  refresh() {
    if (state.catalog[target]) renderMap(target, start, true);
    else return back();
  }
};

export function setupPrerequisiteMap() {
  $("#mapTabBtn").addEventListener("click", () => openInTab(["prerequisite-map", target, ...(start === target ? [] : [start])].join("/")));
}
