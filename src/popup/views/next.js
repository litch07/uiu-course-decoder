// Add course: a search for any course, and below it the courses the student can take next, or without results those of the program.
import { termWord } from "../../shared/curriculum.js";
import { isStarted, suggestedCourses } from "../../shared/eligibility.js";
import { usualExamText } from "../../shared/exam-page.js";
import { courseList } from "../../shared/plan-page.js";
import { hasRecord } from "../../shared/record.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h } from "../dom.js";
import { go, isPhone } from "../router.js";
import { state, statusOf } from "../store.js";
import { courseCopy } from "../ui/course-copy.js";
import { courseSearch } from "../ui/course-search.js";
import { requestAdd, requestRemove } from "../ui/my-courses.js";
import { cell, checkLines, courseCells } from "../ui/plan-rows.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { noResultsCard } from "./wide-cards.js";

let search;
let all = false; // every course of the list is shown
const SHOWN = 8;

function addableRow(code, query = "") {
  return h("div", { class: "row add-row" },
    h("div", { class: "row-copy" },
      h("button", { type: "button", class: "row-copy", onclick: () => go("course", { code }) }, courseCopy(code, { query })),
      h("div", { class: "add-checks" }, checkLines(code), h("span", { class: "line", text: usualExamText(state.catalog[code]) }))),
    h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": `Add ${code} to My plan`, text: "Add", onclick: () => requestAdd(code, "draft") }));
}

/** A course of the program. It stays in the list when it is planned. */
function offeredRow({ code, place }, word, known) {
  const planned = state.draft.includes(code);
  return h("tr", { role: "row" }, courseCells(code, planned ? h("span", { class: "tag", text: "In my plan" }) : null, { place: word ? cell(word, place) : null }),
    known ? cell("For you", h("div", {}, checkLines(code))) : null,
    // The two buttons share an id, so the focus stays on the row after a press.
    cell("", h("button", { type: "button", id: "offered-" + code.replace(" ", "-"), class: "btn btn-secondary btn-small",
      "aria-label": planned ? `Remove ${code} from My plan` : `Add ${code} to My plan`, text: planned ? "Remove" : "Add",
      onclick: () => planned ? requestRemove(code, "draft") : requestAdd(code, "draft") })));
}

/** The courses of the student's program for a trimester, see courseList. Null without a program. */
export function listOf(term) {
  const program = state.programs[state.profile.program];
  return program ? courseList(program, state.offerings[state.profile.program], term, state.catalog, state.major) : null;
}

/** Courses of the program the student can take next, in its order. */
function suggestions(program, term) {
  const offering = state.offerings[state.profile.program];
  const offered = offering?.complete && offering.term === term ? offering.courses : null;
  return suggestedCourses(program, state.states, { planned: state.draft, offered, statusOf, major: state.major }).filter(code => state.catalog[code]);
}

function render() {
  const term = plannedTerm(state.plan.term);
  const program = state.programs[state.profile.program];
  const known = hasRecord(state.record);
  const next = known && !!program?.plan; // results and a published plan say what comes next
  const list = listOf(term);
  const rows = !program ? [] : next ? suggestions(program, term) : list.rows.filter(({ code }) => !isStarted(state.states, code));
  const some = rows.slice(0, all ? rows.length : SHOWN);

  $("#addText").textContent = "For " + termName(term);
  $("#suggestTitle").textContent = next ? "You can take next, in your program's order" : list?.title ?? "";
  $("#suggestRows").replaceChildren(...next ? some.map(code => addableRow(code)) : []);
  $("#offeredTable").hidden = next || !some.length;
  const word = program?.plan ? termWord(program) : ""; // without a published plan, no trimester is known
  $("#offeredPlace").hidden = !word;
  $("#offeredPlace").textContent = word;
  $("#offeredChecks").hidden = !known;
  $("#offeredRows").replaceChildren(...next ? [] : some.map(row => offeredRow(row, word, known)));
  $("#suggestAll").hidden = some.length === rows.length;
  $("#suggestAll").textContent = `Show all ${rows.length}`;
  const note = !program ? "" : next ? rows.length ? "" : `Nothing to suggest for ${termName(term)}. Search above, or look at the electives.` : list.note;
  $("#suggestNone").hidden = !note;
  $("#suggestNone").textContent = note;
  $("#planElectives").hidden = !program?.majors || !!rows.length;
  drawProgramCards($("#planPrograms"), "h3");
  $("#planProgram").hidden = !!program;
  $("#addMore").replaceChildren(...program && !known ? [noResultsCard("See what you can take", "Save your results once. Each course then says if you can take it, or what is missing.")] : []);
  search.render();
}

export const planAdd = {
  enter(params, saved) {
    all = saved?.all ?? false;
    search.set(saved?.query ?? "");
    render();
  },
  save: () => ({ all, query: search.query() }),
  refresh: render,
  escape: () => search.escape(),
  /** On a phone the keyboard would cover the list. */
  focus: () => isPhone() ? null : $("#draftSearch")
};

export function setupNext() {
  // While searching, the results stand in place of the list.
  search = courseSearch("draft", { row: addableRow, shown: 12, onChange: query => { $("#suggestCard").hidden = !!query.trim() || !state.programs[state.profile.program]; } });
  $("#suggestAll").addEventListener("click", () => {
    const first = $("#suggestRows").children.length + $("#offeredRows").children.length;
    all = true;
    render();
    [...$("#suggestRows").children, ...$("#offeredRows").children][first].querySelector("button").focus();
  });
}
