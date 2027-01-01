import { fullDate } from "../../shared/academic-calendar.js";
import { downloadFile } from "../../shared/download.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { RESULT_COLUMNS, displayResultCells, resultsCsv, resultsMarkdown, resultsReport } from "../../shared/results-export.js";
import { plannedTerm } from "../../shared/term.js";
import { $, $$, h } from "../dom.js";
import { courseCredits, courseName, state } from "../store.js";
import { closePaper, exportButton, exportOptions, openPaper, usePaper } from "../ui/paper.js";
import { showToast } from "../ui/toast.js";

const FORMATS = [["csv", "list", "Download CSV"], ["markdown", "file", "Download Markdown"], ["html", "file", "Download HTML"]];
const PAGE = "print-results";
const DETAILS_KEY = "resultsPrintDetails";

/** What was typed here goes with the results, like the name and ID from UCAM. */
export const forgetDetails = () => localStorage.removeItem(DETAILS_KEY);
/** The stored text, "" when nothing was typed or ticked, and the way back for an Undo. */
export const typedDetails = () => localStorage.getItem(DETAILS_KEY) ?? "";
export const putBackDetails = text => text ? localStorage.setItem(DETAILS_KEY, text) : forgetDetails();

/** The boxes start with the name and ID from UCAM, and nothing is included until the student ticks it. */
function restoreDetails() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(DETAILS_KEY)) ?? {}; } catch { /* Open with blank fields when the stored text is invalid. */ }
  for (const toggle of $$("[data-result-detail-toggle]")) {
    const key = toggle.dataset.resultDetailToggle;
    const input = $(`[data-result-detail="${key}"]`);
    input.value = saved[key]?.value ?? state.student?.[key] ?? "";
    toggle.checked = !!saved[key]?.include;
    input.hidden = !toggle.checked;
  }
}

function updateDetails() {
  const details = {};
  for (const toggle of $$("[data-result-detail-toggle]")) {
    const key = toggle.dataset.resultDetailToggle;
    const input = $(`[data-result-detail="${key}"]`);
    input.hidden = !toggle.checked;
    const value = input.value.trim();
    // Only what differs from UCAM is kept here, so there is one copy of the name and ID.
    const typed = value !== (state.student?.[key] ?? "");
    if (typed || toggle.checked) details[key] = { include: toggle.checked, ...(typed && { value }) };
  }
  if (Object.keys(details).length) localStorage.setItem(DETAILS_KEY, JSON.stringify(details));
  else forgetDetails();
  renderPrintResults();
}

function includedDetails() {
  return $$("[data-result-detail-toggle]:checked").flatMap(toggle => {
    const input = $(`[data-result-detail="${toggle.dataset.resultDetailToggle}"]`);
    const value = input.value.trim();
    return value ? [[input.getAttribute("aria-label"), value]] : [];
  });
}

function report() {
  const { record, states, catalog, profile, programs, major, draft, plan } = state;
  const program = programs[profile.program];
  return resultsReport({ record, states, catalog, program, programName: PROGRAM_LABELS[profile.program],
    profileBatch: profile.batch, major: program?.majors?.items[major], planned: draft, planTerm: plannedTerm(plan.term),
    details: includedDetails(), creditsOf: courseCredits, nameOf: courseName });
}

function saveReport(data, action) {
  const csv = action === "csv";
  const name = data.name + (csv ? ".csv" : ".md");
  downloadFile(name, csv ? "\uFEFF" + resultsCsv(data) : resultsMarkdown(data), csv ? "text/csv;charset=utf-8" : "text/markdown;charset=utf-8");
  showToast("Download started: " + name);
}

export function showResultsExports(available) {
  $("#resultsExportButtons").hidden = $("#resultsExportCompact").hidden = !available;
}

function termTable({ label, rows, gpa }) {
  const columns = h("colgroup", {}, RESULT_COLUMNS.map(() => h("col")));
  const heading = h("thead", {},
    h("tr", { class: "results-paper-term" }, h("th", { colspan: RESULT_COLUMNS.length },
      h("span", { class: "results-term-heading" }, h("span", { text: label }),
        gpa && h("span", { class: "results-term-gpa", text: `${gpa.label} ${gpa.value}` })))),
    h("tr", {}, RESULT_COLUMNS.map(text => h("th", { scope: "col", text }))));
  const body = h("tbody", {}, rows.map(row => h("tr", {},
    displayResultCells(row).map((value, index) => h(index === 0 ? "th" : "td", {
      scope: index === 0 ? "row" : undefined, text: String(value ?? "—")
    })))));
  return h("div", { class: "results-paper-table" },
    h("table", { "aria-label": label }, columns, heading, body));
}

function renderPrintResults() {
  const data = report();
  const paper = $("#printResultsPaper");
  const heading = $("#printResultsTitle").textContent;
  const empty = !data.groups.length;
  paper.hidden = $("#printResultsButtons").hidden = $("#printResultsDetails").hidden = empty;
  $("#printResultsEmpty").hidden = !empty;
  if (empty) {
    paper.replaceChildren();
    closePaper(heading);
    return;
  }
  const context = [data.program, data.batch && `Batch ${data.batch}`, data.major && `Major: ${data.major}`].filter(Boolean);
  paper.replaceChildren(
    h("header", { class: "results-paper-heading" },
      h("div", { class: "results-paper-top" }, h("h2", { text: data.title }),
        h("span", { class: "results-paper-brand" }, h("img", { src: "../../icons/icon.svg", alt: "", width: "24", height: "24" }),
          h("span", { text: "UIU Course Code Decoder" }))),
      context.length > 0 && h("p", { text: context.join(" · ") }),
      h("p", { class: "results-paper-note", text: `${data.note} · Generated ${fullDate(data.date)}` }),
      h("p", { class: "results-paper-note", text: data.source }),
      data.details.length > 0 && h("dl", { class: "results-paper-student" }, data.details.map(([label, value]) => h("div", {}, h("dt", { text: label }), h("dd", { text: value }))))),
    ...(data.figures.length ? [h("dl", { class: "results-paper-figures" }, data.figures.map(([label, value]) =>
      h("div", {}, h("dt", { text: label }), h("dd", { text: value }))))] : []),
    ...data.groups.map(termTable),
    h("footer", { class: "results-paper-note results-paper-footer", text: "Generated with UIU Course Code Decoder" }));
  openPaper({ size: "A4 portrait", margins: "14mm", title: heading, name: data.name });
}

export const printResults = {
  enter() {
    restoreDetails();
    renderPrintResults();
  },
  refresh: renderPrintResults,
  leave: closePaper
};

export function setupResultsExport() {
  for (const toggle of $$("[data-result-detail-toggle]")) toggle.addEventListener("change", updateDetails);
  for (const input of $$("[data-result-detail]")) input.addEventListener("input", updateDetails);
  exportButton("#resultsExportButtons", "results", PAGE, { compact: "#resultsExportCompact" });
  exportOptions("#printResultsButtons", action => {
    if (action === "print" || action === "html") usePaper($("#printResultsPaper"), action);
    else saveReport(report(), action);
  }, { formats: FORMATS });
}
