// Add course: a search in the courses of the program, or in every course after a press, and below it the courses the student can take next, or without results those of the program.
import { termWord } from "../../shared/curriculum.js";
import { isStarted, suggestedCourses } from "../../shared/eligibility.js";
import { usualExamText } from "../../shared/exam-page.js";
import { courseList, programScope } from "../../shared/plan-page.js";
import { hasRecord } from "../../shared/record.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h } from "../dom.js";
import { go, isPhone } from "../router.js";
import { state, statusOf } from "../store.js";
import { courseSearch } from "../ui/course-search.js";
import { requestAdd, requestRemove } from "../ui/my-courses.js";
import { checkLines, choiceRow } from "../ui/plan-rows.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { noResultsCard } from "./wide-cards.js";

let search;
let all = false; // every course of the list is shown
const SHOWN = 8;

const usualExam = code => usualExamText(state.catalog[code]);

/** A search result or a suggestion. A planned course stays among the results, with a button that removes it. */
export function addableRow(code, query = "", add = () => requestAdd(code, "draft")) {
  const planned = state.draft.includes(code);
  return choiceRow(code, { query, status: [usualExam(code)], checks: checkLines(code),
    tags: planned ? [h("span", { class: "tag", text: "In my plan" })] : [],
    // The two buttons of a result share an id, so the focus stays on the row after a press.
    button: h("button", { type: "button", ...query && { id: "found-" + code.replace(" ", "-") }, class: "btn btn-secondary btn-small",
      ...planned && { "data-remove": "" }, "aria-label": planned ? `Remove ${code} from My plan` : `Add ${code} to My plan`,
      text: planned ? "Remove" : "Add", onclick: planned ? () => requestRemove(code, "draft") : add }) });
}

/** A course of the program. It stays in the list when it is planned. word: what its place in the program is called */
function offeredRow({ code, place }, word, known) {
  const planned = state.draft.includes(code);
  return choiceRow(code, { status: [word && place && (place === "Elective" ? place : `${word} ${place}`), usualExam(code)],
    tags: planned ? [h("span", { class: "tag", text: "In my plan" })] : [],
    checks: known ? checkLines(code) : [],
    // The two buttons share an id, so the focus stays on the row after a press.
    button: h("button", { type: "button", id: "offered-" + code.replace(" ", "-"), class: "btn btn-secondary btn-small",
      "aria-label": planned ? `Remove ${code} from My plan` : `Add ${code} to My plan`, text: planned ? "Remove" : "Add",
      onclick: () => planned ? requestRemove(code, "draft") : requestAdd(code, "draft") }) });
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
  $("#suggestTitle").textContent = next ? "Suggested courses, in curriculum order" : list?.title ?? "";
  const word = program?.plan ? termWord(program) : ""; // without a published plan, no trimester is known
  $("#suggestRows").replaceChildren(...some.map(row => next ? addableRow(row) : offeredRow(row, word, known)));
  $("#suggestAll").hidden = some.length === rows.length;
  $("#suggestAll").textContent = `Show all ${rows.length}`;
  const note = !program ? "" : next ? rows.length ? "" : `Nothing to suggest for ${termName(term)}. Search above, or look at the electives.` : list.note;
  $("#suggestNone").hidden = !note;
  $("#suggestNone").textContent = note;
  $("#planElectives").hidden = !program?.majors || !!rows.length;
  drawProgramCards($("#planPrograms"), "h3");
  $("#planProgram").hidden = !!program;
  $("#addMore").replaceChildren(...program && !known ? [noResultsCard("Check prerequisites", "Save your results once. Each course then says whether its prerequisites are met.")] : []);
  search.render();
}

export const planAdd = {
  enter(params, saved) {
    all = saved?.all ?? false;
    search.narrow();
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
  search = courseSearch("draft", { row: addableRow, shown: 12,
    scope: () => programScope(state.programs[state.profile.program]),
    onChange: query => { $("#suggestCard").hidden = !!query.trim() || !state.programs[state.profile.program]; } });
  $("#suggestAll").addEventListener("click", () => {
    const first = $("#suggestRows").children.length;
    all = true;
    render();
    $("#suggestRows").children[first].querySelector("button").focus();
  });
}
