// Advising sheet: the courses of My plan as one table with the total credits, to print or save as PDF for the advisor.
import { cleanSheet, sheetHead, storedSheet } from "../../shared/advising-sheet.js";
import { creditSummary } from "../../shared/plan.js";
import { myPlan } from "../../shared/plan-page.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h, plural } from "../dom.js";
import { save, state } from "../store.js";

const FIELDS = { term: "#sheetTerm", name: "#sheetName", studentId: "#sheetStudentId" };

function row({ code, name, credits, exam }) {
  return h("tr", {}, h("td", {}, h("strong", { text: name || "Not in the course catalog" }), h("span", { class: "sheet-code", text: code })),
    h("td", { text: exam || "Exam time not listed" }),
    h("td", { class: "sheet-credits", text: credits ? credits.toFixed(1) : "–" }));
}

function draw() {
  const codes = state.draft;
  $("#sheetEmpty").hidden = !!codes.length;
  $("#sheet").hidden = $("#sheetPrint").hidden = !codes.length;
  // The typed details are on other pages to print too, so they can be changed without a plan.
  $("#sheetSide").hidden = !codes.length && !storedSheet(state.sheet);
  if (!codes.length) return;
  const term = plannedTerm(state.plan.term);
  const { title, lines } = sheetHead(state.sheet, term, termName(term));
  $("#sheet").replaceChildren(...[
    h("h1", { text: title }),
    lines.length > 0 && h("div", { class: "sheet-lines" }, lines.map(([label, value]) => h("p", {}, h("span", { text: label + ": " }), h("strong", { text: value })))),
    h("table", { class: "sheet-table" },
      h("thead", {}, h("tr", {}, ["Course", "Exam slot", "Credits"].map(text => h("th", { scope: "col", text })))),
      h("tbody", {}, myPlan(codes, state.catalog, state.plan.courses).rows.map(row)),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row", text: "Total, " + plural(codes.length, "course") }),
        h("td", { class: "sheet-credits", colSpan: 2, text: creditSummary(codes, state.catalog, state.plan.courses).label })))),
    h("p", { class: "sheet-note", text: "Made with UIU Course Decoder. Exam slots are tentative. This is not a UIU document." })].filter(Boolean));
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

export const advisingSheet = { enter: render, refresh: render };

export function setupAdvisingSheet() {
  $("#sheetPrint").addEventListener("click", () => print());
  for (const [key, id] of Object.entries(FIELDS)) $(id).addEventListener("input", event => type(key, event.target.value));
}
