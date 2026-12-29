// Advising sheet: the courses of My plan as one table with the total credits, to print or download for the advisor.
import { cleanSheet, sheetHead, storedSheet } from "../../shared/advising-sheet.js";
import { EXAM_NOT_LISTED } from "../../shared/exam-page.js";
import { exportName } from "../../shared/export-page.js";
import { creditSummary } from "../../shared/plan.js";
import { myPlan } from "../../shared/plan-page.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h, plural } from "../dom.js";
import { save, state } from "../store.js";
import { closePaper, openPaper, paperFoot, paperButtons, paperHead, usePaper } from "../ui/paper.js";

const FIELDS = { term: "#sheetTerm", name: "#sheetName", studentId: "#sheetStudentId" };

function row({ code, name, credits, exam }) {
  return h("tr", {}, h("td", {}, h("strong", { text: name || "Not in the course catalog" }), h("span", { class: "paper-muted", text: code })),
    h("td", { text: !exam || exam === EXAM_NOT_LISTED ? "Not listed" : exam }),
    h("td", { class: "paper-credits", text: credits ? credits.toFixed(1) : "–" }));
}

function draw() {
  const codes = state.draft;
  $("#sheetEmpty").hidden = !!codes.length;
  $("#sheetPage").hidden = $("#sheetButtons").hidden = !codes.length;
  // The typed details are on other pages to print too, so they can be changed without a plan.
  $("#sheetSide").hidden = !codes.length && !storedSheet(state.sheet);
  if (!codes.length) return closePaper();
  const planned = plannedTerm(state.plan.term);
  const { title, term, lines } = sheetHead(state.sheet, planned, termName(planned));
  openPaper({ size: "A4 portrait", title: [title, term].join(", "), name: exportName("advising-sheet", { term }) });
  $("#sheet").replaceChildren(
    paperHead(title, term, lines),
    h("table", { class: "paper-table paper-plan", "aria-label": title },
      h("thead", {}, h("tr", {}, ["Course", "Tentative exam", "Credits"].map(text => h("th", { scope: "col", text })))),
      h("tbody", {}, myPlan(codes, state.catalog, state.plan.courses).rows.map(row)),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row", text: "Total, " + plural(codes.length, "course") }),
        h("td", { class: "paper-credits", colSpan: 2, text: creditSummary(codes, state.catalog, state.plan.courses).label })))),
    paperFoot("Tentative exam days and slots can change. This is not a UIU document."));
}

function render() {
  const term = plannedTerm(state.plan.term);
  $("#sheetTerm").placeholder = termName(term);
  for (const [key, id] of Object.entries(FIELDS)) {
    const field = $(id);
    // What is being typed is not written over.
    if (field !== document.activeElement) field.value = key === "term" && state.sheet.forTerm !== term ? "" : state.sheet[key];
  }
  draw();
}

function type(key, value) {
  const forTerm = key === "term" ? plannedTerm(state.plan.term) : state.sheet.forTerm;
  state.sheet = cleanSheet({ ...state.sheet, [key]: value, forTerm });
  draw();
  save({ [KEYS.advisingSheet]: storedSheet(state.sheet) });
}

export const advisingSheet = { enter: render, refresh: render, leave: closePaper };

export function setupAdvisingSheet() {
  paperButtons("#sheetButtons", "the advising sheet", action => usePaper($("#sheet"), action));
  for (const [key, id] of Object.entries(FIELDS)) $(id).addEventListener("input", event => type(key, event.target.value));
}
