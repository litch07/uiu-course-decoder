// The roadmap of a course: the courses before it in order, the course, and the courses after it.
import { auditCatalog, courseCode, normalizeCourse, overrideIssues, prerequisiteCodes, prerequisiteGraph } from "../../shared/catalog.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { stateLabel } from "../../shared/record.js";
import { joined, plural } from "../../shared/words.js";
import { $, h } from "../dom.js";
import { state } from "../store.js";
import { courseRow, curriculumFor } from "./course.js";

let code = "";
let guessFrom = "";

const stateOf = target => state.states[target] ? stateLabel(state.states[target]) : "";

const part = (title, info, ...rows) => h("section", {},
  h("h2", { class: "group-label" }, h("span", { text: title }), info ? h("span", { text: info }) : null), h("div", { class: "card rows" }, ...rows));

/** The courses to pass first, in steps. Each step needs only courses of the steps above it. */
function steps(graph, course) {
  const list = graph.stages(code);
  if (!list.length) {
    return [part("Before it", "", h("p", { class: "list-note", text: course.prerequisites[0] === "None" ? "No other course." : "The catalog lists none. Check with your department." }))];
  }
  return list.map(({ codes, unresolved }, index) => part(unresolved ? "These courses need each other" : `Step ${index + 1}`, plural(codes.length, "course"),
    unresolved ? h("p", { class: "list-note is-warning", text: "So they have no order. Check them with your department before you plan." }) : null,
    ...codes.map(target => {
      const own = graph.catalog[target] ? prerequisiteCodes(graph.catalog[target]) : [];
      return courseRow(target, { start: guessFrom, state: stateOf(target), note: own.length ? "Needs " + joined(own) : "" });
    })));
}

function render() {
  const graph = prerequisiteGraph(state.catalog, curriculumFor(guessFrom));
  const course = normalizeCourse(graph.catalog[code]);
  $("#roadmapTitle").textContent = course.name || code;
  $("#roadmapCourse").textContent = [course.name && code, "Prerequisite roadmap"].filter(Boolean).join(" · ");
  $("#roadmapProgram").textContent = `By the rules of ${PROGRAM_LABELS[graph.curriculum] || graph.curriculum}.`
    + (state.profile.program ? "" : " Choose your program in Settings to see its own rules.");

  const reachable = new Set([code, ...graph.chain(code).levels.flatMap(level => level.codes)]);
  const issues = [...auditCatalog(state.catalog, graph.curriculum), ...overrideIssues(state.layers.shared, state.layers.user)]
    .filter(issue => reachable.has(issue.code)).map(issue => issue.message);
  $("#roadmapNotes").replaceChildren(...[...new Set(issues)].map(text => h("p", { class: "note is-warning", text })));

  const unlocks = graph.unlocks(code);
  $("#roadmapParts").replaceChildren(
    ...steps(graph, course),
    // Its name and code are the title of the page.
    h("section", { class: "road-here" }, h("div", { class: "row" },
      h("div", { class: "row-copy" }, h("strong", { text: "This course" }), course.prerequisiteNote ? h("span", { text: course.prerequisiteNote }) : null),
      stateOf(code) ? h("span", { class: "meta", text: stateOf(code) }) : null)),
    part("After it", unlocks.length ? plural(unlocks.length, "course") : "", ...(unlocks.length ? unlocks.map(target => {
      const others = prerequisiteCodes(graph.catalog[target]).filter(item => item !== code);
      return courseRow(target, { start: guessFrom, state: stateOf(target), note: others.length ? "Also needs " + joined(others) : "" });
    }) : [h("p", { class: "list-note", text: "No later course needs it." })])));
}

export const roadmap = {
  enter(params) {
    code = courseCode(params.code);
    guessFrom = params.guessFrom || code;
    render();
  },
  refresh() { if (state.catalog[code]) render(); }
};
