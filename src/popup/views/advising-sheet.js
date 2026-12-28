// Advising sheet: the courses of My plan as one table with the total credits, to print or save as PDF for the advisor.
import { creditSummary } from "../../shared/plan.js";
import { myPlan } from "../../shared/plan-page.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h, plural } from "../dom.js";
import { state } from "../store.js";

const line = label => h("div", { class: "sheet-line" }, h("span", { text: label }));

function row({ code, name, credits, exam }) {
  return h("tr", {}, h("td", { class: "sheet-code", text: code }), h("td", { text: name || "Not in the course catalog" }),
    h("td", { text: exam || "Exam time not listed" }),
    h("td", { class: "sheet-credits", text: credits ? credits.toFixed(1) : "–" }));
}

function render() {
  const codes = state.draft;
  $("#sheetEmpty").hidden = !!codes.length;
  $("#sheetSide").hidden = $("#sheet").hidden = !codes.length;
  if (!codes.length) return;
  $("#sheet").replaceChildren(
    h("h1", { text: `Course plan, ${termName(plannedTerm(state.plan.term))}` }),
    h("div", { class: "sheet-lines" }, line("Name"), line("Student ID")),
    h("table", { class: "sheet-table" },
      h("thead", {}, h("tr", {}, ["Code", "Course name", "Exam slot", "Credits"].map(text => h("th", { scope: "col", text })))),
      h("tbody", {}, myPlan(codes, state.catalog, state.plan.courses).rows.map(row)),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row", colSpan: 2, text: "Total, " + plural(codes.length, "course") }),
        h("td", { class: "sheet-credits", colSpan: 2, text: creditSummary(codes, state.catalog, state.plan.courses).label })))),
    h("p", { class: "sheet-note", text: "Made with UIU Course Decoder. Exam slots are the usual ones. This is not a UIU document." }));
}

export const advisingSheet = { enter: render, refresh: render };

export function setupAdvisingSheet() {
  $("#sheetPrint").addEventListener("click", () => print());
}
