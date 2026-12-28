// Plan: the courses for the next trimester as a table with their exam days, and beside it what can be added (next.js). It always opens in a browser tab.
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { classesBegin, examDaysNote, myPlan, planExamDays, planFigures } from "../../shared/plan-page.js";
import { hasRecord } from "../../shared/record.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, $$, arrowKeys, h, icon } from "../dom.js";
import { isPhone } from "../router.js";
import { save, state } from "../store.js";
import { requestRemove } from "../ui/my-courses.js";
import { cell, checkLines, checksOf, courseCells } from "../ui/plan-rows.js";
import { showToast } from "../ui/toast.js";
import { listOf, next, setupNext } from "./next.js";
import { datesCard, noResultsCard, showFigures } from "./wide-cards.js";

let side = "plan"; // a phone shows one side: "plan" or "add"
let placed = ""; // how the sides stand now, see placeSides
let collecting = false; // the plan was empty: the courses to add have the wide side, and keep it while they are added

function plannedRow({ code, name, credits, taken, known }) {
  const lines = known ? checkLines(code) : [];
  return h("tr", { role: "row" }, courseCells(code, taken ? h("span", { class: "tag", title: "Taken on UCAM's Pre Advising page", text: "Taken in UCAM" }) : null, { name, credits }),
    cell("To check", lines.length ? h("div", {}, lines) : null),
    cell("", h("button", { type: "button", class: "icon-btn", title: `Remove ${code} from My plan`, "aria-label": `Remove ${code} from My plan`, onclick: () => requestRemove(code, "draft") }, icon("x"))));
}

const examDay = ({ day, exams }) => h("li", { class: exams.length > 1 ? "is-full" : exams.length ? "is-taken" : "" }, h("strong", { text: day }),
  exams.length ? exams.map(({ code, slot }) => h("span", { class: "line" }, slot && h("strong", { text: slot + " " }), code)) : h("span", { class: "sr-only", text: "No exam" }));

function renderExams(codes) {
  const days = planExamDays(codes, state.catalog);
  $("#planExams").hidden = !days.some(({ exams }) => exams.length);
  $("#planExamDays").replaceChildren(...days.map(examDay));
  $("#planExamsNote").textContent = examDaysNote(codes, state.catalog);
}

/** The classes of the planned trimester are saved, so the plan has done its work. */
async function clearPlan() {
  const before = state.plan;
  await save({ [KEYS.draftCourses]: null });
  showToast("Your plan is cleared.", "info", { label: "Undo", run: () => save({ [KEYS.draftCourses]: before }) });
}

function render() {
  const { draft, catalog, plan: { courses } } = state;
  const phone = isPhone();
  if (!draft.length) collecting = true;
  placeSides();
  const { note, rows } = myPlan(draft, catalog, courses);
  const term = plannedTerm(state.plan.term);
  $("#planTitle").textContent = "Plan for " + termName(term);
  $("#planSubtitle").textContent = [PROGRAM_LABELS[state.profile.program], !phone && "The plan is only for you, you register in UCAM."].filter(Boolean).join(". ");
  showFigures($("#planFigures"), planFigures({ codes: draft, catalog, courses, checks: rows.map(({ code, known }) => known ? checksOf(code) : []), list: listOf(term), term, begin: classesBegin(state.calendar, term) }));
  $("#planRegistered").hidden = !draft.length || !state.plan.term || state.plan.term !== state.records.term || !state.mine.length;
  $("#planRegisteredText").textContent = `You are registered for ${termName(state.plan.term)}. Clear this plan?`;
  $("#planSheet").hidden = $("#planSheetPhone").hidden = !draft.length;
  $("#planCount").textContent = draft.length ? ` (${draft.length})` : "";
  $("#planUpdate").classList.toggle("btn-primary", !draft.length);
  $("#planUpdate").classList.toggle("btn-secondary", !!draft.length);
  $("#planRemoveAll").hidden = draft.length < 2;
  $("#planEmpty").hidden = !!rows.length;
  $("#planTable").hidden = !rows.length;
  $("#planRows").replaceChildren(...rows.map(plannedRow));
  $("#planNote").hidden = !note;
  $("#planNote").textContent = note;
  renderExams(draft);
  $("#planMore").replaceChildren(...[
    !hasRecord(state.record) && noResultsCard("See what you can take", "Save your results once. Each course then says if you can take it, or what is missing."),
    collecting && datesCard(state.calendar, ["registration", "final", "next-term", "classes-begin"])
  ].filter(Boolean));
  next.render(collecting);
}

/** The side with more to show comes first and is the wide one. The small cards stand below the other. On a phone they stand below My plan. */
function placeSides() {
  const wanted = isPhone() ? "phone" : collecting ? "add" : "plan";
  if (placed === wanted) return;
  placed = wanted;
  const [wide, narrow] = wanted === "add" ? ["#addSide", "#planSide"] : ["#planSide", "#addSide"];
  $("#planPanes").prepend($(wide), $(narrow));
  $(wanted === "phone" ? "#planSide" : narrow).append($("#planMore"));
}

/** Shows one side on a phone. */
function showSide(name, focus = false) {
  side = name;
  $("#planPanes").dataset.side = name;
  for (const button of $$("#planSides [data-side]")) {
    const selected = button.dataset.side === name;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
}

export const plan = {
  enter(params, saved) {
    // Once UCAM has filled the plan, it is what the page is about.
    collecting = !state.draft.length || (saved?.collecting === true && !Object.values(state.plan.courses).some(({ taken }) => taken));
    showSide(saved?.side ?? (state.draft.length ? "plan" : "add"));
    next.start(saved);
    render();
  },
  save: () => ({ ...next.save(), collecting, side }),
  refresh: render,
  escape: () => next.escape()
};

export function setupPlan() {
  setupNext();
  for (const button of $$("#planSides [data-side]")) button.addEventListener("click", () => showSide(button.dataset.side));
  arrowKeys($("#planSides"), "[data-side]", button => showSide(button.dataset.side, true));
  $("#planClearBtn").addEventListener("click", clearPlan);
  $("#planRemoveAll").addEventListener("click", () => requestRemove("", "draft"));
}
