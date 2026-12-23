// Advising sheet: the courses of Plan next as one table with the total credits, to print or save as PDF for the advisor.
import { normalizeCourse } from "../../shared/catalog.js";
import { creditSummary, examLabel } from "../../shared/plan.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, creditText, h, plural } from "../dom.js";
import { courseName, state } from "../store.js";

const line = label => h("div", { class: "sheet-line" }, h("span", { text: label }));

function row(code) {
  const { credits, examDay, examSlot } = normalizeCourse(state.catalog[code]);
  return h("tr", {}, h("td", { class: "sheet-code", text: code }), h("td", { text: courseName(code) || state.plan.courses[code]?.title }),
    h("td", { text: examLabel(examDay, examSlot) || "Not listed" }),
    h("td", { class: "sheet-credits", text: creditText(credits ?? state.plan.courses[code]?.credits, "–").replace(/ Cr$/, "") }));
}

function render() {
  const codes = state.draft;
  $("#sheetPrint").disabled = !codes.length;
  $("#sheet").replaceChildren(
    h("h1", { text: `Course plan, ${termName(plannedTerm(state.plan.term))}` }),
    h("div", { class: "sheet-lines" }, line("Name"), line("Student ID")),
    codes.length ? h("table", { class: "sheet-table" },
      h("thead", {}, h("tr", {}, ["Code", "Course name", "Exam slot", "Credits"].map(text => h("th", { scope: "col", text })))),
      h("tbody", {}, codes.map(row)),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row", colSpan: 2, text: "Total, " + plural(codes.length, "course") }),
        h("td", { class: "sheet-credits", colSpan: 2, text: creditSummary(codes, state.catalog, state.plan.courses).label }))))
      : h("p", { class: "sheet-note", text: "Nothing is planned yet. Add courses in My courses, under Plan next." }),
    h("p", { class: "sheet-note", text: "Made with UIU Course Decoder. Exam slots are the usual ones. This is not a UIU document." }));
}

const inTab = () => document.documentElement.classList.contains("in-tab");

export const advisingSheet = {
  enter(params) {
    render();
    if (params.tab !== "print") return;
    // A reload shows the sheet without printing it again.
    history.replaceState(null, "", "#advising-sheet");
    setTimeout(() => print(), 300);
  },
  refresh: render
};

export function setupAdvisingSheet() {
  // The popup is too small to print from, so the sheet opens in a tab first.
  $("#sheetPrint").addEventListener("click", () => inTab() ? print() : chrome.tabs.create({ url: location.pathname + "#advising-sheet/print" }));
}
