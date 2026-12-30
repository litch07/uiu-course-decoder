import { fullDate } from "../../shared/academic-calendar.js";
import { downloadFile } from "../../shared/download.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { RESULT_COLUMNS, resultCells, resultsCsv, resultsMarkdown, resultsReport } from "../../shared/results-export.js";
import { plannedTerm } from "../../shared/term.js";
import { $, $$, h } from "../dom.js";
import { current, go, setParams } from "../router.js";
import { courseCredits, courseName, state } from "../store.js";
import { closePaper, openPaper, paperButtons } from "../ui/paper.js";
import { showToast } from "../ui/toast.js";

const FORMATS = [["csv", "list", "CSV spreadsheet"], ["markdown", "file", "Markdown"]];
const PAGE = "print-results";

function report() {
  const { record, states, catalog, profile, programs, major, draft, plan } = state;
  const program = programs[profile.program];
  return resultsReport({ record, states, catalog, program, programName: PROGRAM_LABELS[profile.program],
    profileBatch: profile.batch, major: program?.majors?.items[major], planned: draft, planTerm: plannedTerm(plan.term),
    creditsOf: courseCredits, nameOf: courseName });
}

function saveReport(data, action) {
  const csv = action === "csv";
  const name = data.name + (csv ? ".csv" : ".md");
  downloadFile(name, csv ? "\uFEFF" + resultsCsv(data) : resultsMarkdown(data), csv ? "text/csv;charset=utf-8" : "text/markdown;charset=utf-8");
  showToast("Download started: " + name);
}

function resultsAction(action) {
  if (action === "print" || action === "pdf") return go(PAGE, action === "pdf" ? { action } : {});
  saveReport(report(), action);
}

export function showResultsExports(available) {
  $("#resultsExportButtons").hidden = !available;
  for (const button of $$("[data-results-export-small]")) button.hidden = !available;
}

function termTable({ label, rows }) {
  const columns = h("colgroup", {}, RESULT_COLUMNS.map(() => h("col")));
  const heading = h("thead", {},
    h("tr", { class: "results-paper-term" }, h("th", { colspan: RESULT_COLUMNS.length, text: label })),
    h("tr", {}, RESULT_COLUMNS.map(text => h("th", { scope: "col", text }))));
  const body = h("tbody", {}, rows.map(row => h("tr", {},
    resultCells(row).map((value, index) => h(index === 0 ? "th" : "td", {
      scope: index === 0 ? "row" : undefined, text: String(value ?? "—")
    })))));
  return h("div", { class: "results-paper-table" },
    h("table", { "aria-label": label }, columns, heading, body));
}

function renderPrintResults() {
  const data = report();
  const paper = $("#printResultsPaper");
  const empty = !data.groups.length;
  paper.hidden = $("#printResultsButtons").hidden = empty;
  $("#printResultsEmpty").hidden = !empty;
  if (empty) {
    paper.replaceChildren();
    closePaper();
    return;
  }
  const context = [data.program, data.batch && `Batch ${data.batch}`, data.major && `Major: ${data.major}`].filter(Boolean);
  paper.replaceChildren(
    h("header", { class: "results-paper-heading" },
      h("h2", { text: data.title }),
      context.length > 0 && h("p", { text: context.join(" · ") }),
      h("p", { class: "results-paper-note", text: `Generated ${fullDate(data.date)}` }),
      h("p", { class: "results-paper-note", text: data.note })),
    h("dl", { class: "results-paper-figures" }, data.figures.map(([label, value]) =>
      h("div", {}, h("dt", { text: label }), h("dd", { text: value })))),
    ...data.groups.map(termTable));
  openPaper({ size: "A4 portrait", margins: "14mm", title: data.title, name: data.name });
}

export const printResults = {
  enter({ action } = {}) {
    renderPrintResults();
    if (action === "pdf" && !$("#printResultsPaper").hidden) {
      const entry = current();
      setParams(PAGE, { action: "" });
      setTimeout(() => { if (current() === entry && !$("#printResultsPaper").hidden) window.print(); }, 300);
    }
  },
  refresh: renderPrintResults,
  leave: closePaper
};

export function setupResultsExport() {
  paperButtons("#resultsExportButtons", "results", resultsAction, { formats: FORMATS, primary: false });
  paperButtons("#printResultsButtons", "results", action => {
    if (action === "print" || action === "pdf") window.print();
    else saveReport(report(), action);
  }, { formats: FORMATS });
  for (const button of $$("[data-results-export-small]")) {
    button.addEventListener("click", () => resultsAction(button.dataset.resultsExportSmall));
  }
}
