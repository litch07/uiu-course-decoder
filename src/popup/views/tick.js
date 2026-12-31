// Tick courses, for those who do not save their results from UCAM: a box for each course on the Results page.
import { programGroups } from "../../shared/catalog-page.js";
import { PASSING_GRADES } from "../../shared/grading.js";
import { stateLabel } from "../../shared/record.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, h } from "../dom.js";
import { send, state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { drawFolds } from "../ui/folds.js";
import { showToast } from "../ui/toast.js";
import { groupFold } from "./program-list.js";

/** The box of a course. Results from UCAM decide for the courses they have, so those cannot be changed here. */
function tickBox(code) {
  const own = state.states[code];
  return h("input", { type: "checkbox", checked: own?.state === "done", disabled: !!own && !own.marked, dataset: { tick: code },
    onchange: async ({ target }) => {
      try { await send({ type: MESSAGES.markDone, code, done: target.checked }); }
      catch { target.checked = !target.checked; showToast("Could not save. Try again.", "error"); }
    } });
}

/** The grade of a course the student marked. It can stay empty: then UCAM's CGPA stays as it is. */
export function gradeSelect(code) {
  const { grade = "" } = state.states[code];
  const select = h("select", { class: "input grade-select", "aria-label": `Grade for ${code}, optional`, title: "Optional. A grade makes the CGPA an estimate.", dataset: { tick: code + " grade" },
    onchange: async () => {
      try { await send({ type: MESSAGES.markDone, code, done: true, grade: select.value }); }
      catch { select.value = grade; showToast("Could not save. Try again.", "error"); }
    } }, h("option", { value: "", text: grade ? "No grade" : "Add grade" }), PASSING_GRADES.map(value => h("option", { value, text: value })));
  select.value = grade;
  return select;
}

/** A course to tick. A marked one has its grade beside it, outside the label, so a press there does not take the mark away. */
function tickRow(code, name, end = null) {
  const label = h("label", { class: name }, tickBox(code), courseText(code), end);
  return state.states[code]?.marked ? h("div", { class: "tick-row" }, label, gradeSelect(code)) : label;
}

/** A course in a trimester. */
export const tickItem = code => tickRow(code, "degree-row");

function row(code) {
  const own = state.states[code];
  return tickRow(code, "row", own && !own.marked ? h("span", { class: "meta", text: stateLabel(own) }) : null);
}

/** The lists to choose from, which stand in no trimester. box: where they are drawn. */
export function drawTickLists(box, program) {
  const groups = programGroups(program, state.catalog, { major: state.major }).filter(({ parts }) => parts.length);
  const placed = new Set((program.plan ?? []).flat());
  drawFolds(box, groups.filter(({ parts }) => parts.some(({ codes }) => codes.some(code => !placed.has(code)))).map(group => groupFold({ ...group, picks: [] }, row)));
}

/** Draws with `draw` and keeps the focus on the box it was on. */
export function keepTicked(draw) {
  const ticked = document.activeElement?.dataset?.tick;
  draw();
  if (ticked) $(`[data-tick="${ticked}"]`)?.focus({ preventScroll: true });
}
