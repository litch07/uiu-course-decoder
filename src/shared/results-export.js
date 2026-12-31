// One transcript model for the Results print sheet, Markdown and CSV.
import { normalizeCourse } from "./catalog.js";
import { spreadsheetCsv } from "./csv.js";
import { sumCredits } from "./curriculum.js";
import { isStarted } from "./eligibility.js";
import { gradeAverages, gradePoint } from "./grading.js";
import { attemptStatus, completedCredits } from "./record.js";
import { isTerm, termName, termNumber } from "./term.js";
import { dateStamp } from "./time.js";

export const RESULT_COLUMNS = ["Course ID", "Course Name", "Credit", "Grade", "Grade Point", "Status"];
const CSV_COLUMNS = ["Trimester", "Course Code", "Course Name", "Credits", "Grade", "Point", "Status"];
const GRADED = new Set(["Completed", "Failed"]);

export function resultsReport({ record, states, catalog, program, programName, profileBatch, major = "", planned = [], planTerm = "",
  creditsOf = code => normalizeCourse(catalog[code]).credits, nameOf = code => normalizeCourse(catalog[code]).name, date = dateStamp() }) {
  const batch = record.batch || (isTerm(profileBatch) ? profileBatch : "");
  const { terms, cgpa, estimated } = gradeAverages(states, record.cgpa, creditsOf);
  const ordinal = term => program?.termName ? 0 : termNumber(batch, term);
  const groups = new Map();
  const addRow = (term, row, fallback) => {
    const key = term || fallback;
    if (!groups.has(key)) {
      const number = ordinal(term);
      const label = term ? [number && `Trimester ${number}`, `${termName(term)} (${term})`].filter(Boolean).join(" · ") : fallback;
      groups.set(key, { term, label, gpa: terms.get(term), rows: [] });
    }
    groups.get(key).rows.push(row);
  };
  const noTerm = "Trimester not recorded";
  const marked = "Marked completed";
  const running = [];
  // Results counts running and planned credits without courses that are done or running already, so the labels say when these are in.
  let [retaking, replanning] = [false, false];
  const plannedCredits = [];
  for (const [code, own] of Object.entries(states)) {
    const attempts = [...own.attempts].sort((a, b) => a.term.localeCompare(b.term));
    let gradedTerm = "";
    for (const attempt of attempts) {
      const status = attemptStatus(attempt);
      const retake = gradedTerm && attempt.term > gradedTerm;
      addRow(attempt.term, {
        code: attempt.code, name: attempt.title || nameOf(code), credits: attempt.credits ?? own.credits ?? creditsOf(code),
        grade: attempt.grade, point: gradePoint(attempt), status: status + (retake ? " (retake)" : "")
      }, status === "Waived" ? "Waived and transferred" : noTerm);
      if (!gradedTerm && attempt.term && GRADED.has(status)) gradedTerm = attempt.term;
    }
    const latest = attempts.at(-1);
    if (latest?.status === "running") {
      running.push(latest.credits ?? own.credits ?? creditsOf(code) ?? 0);
      retaking ||= own.retaking;
    }
    if (own.marked) addRow("", { code, name: nameOf(code), credits: own.credits ?? creditsOf(code), status: marked }, marked);
  }
  for (const code of new Set(planned)) {
    const own = states[code];
    if (planTerm && own?.attempts.some(({ term }) => term === planTerm)) continue;
    const credits = creditsOf(code) ?? own?.credits;
    const retake = own?.attempts.some(attempt => (!planTerm || !attempt.term || attempt.term < planTerm) && GRADED.has(attemptStatus(attempt)));
    plannedCredits.push(credits ?? 0);
    replanning ||= isStarted(states, code);
    addRow(planTerm, { code, name: nameOf(code) || own?.title || "", credits,
      status: retake ? "Planned (retake)" : "Planned" }, "Planned courses");
  }
  const required = record.degreeCredits ?? program?.credits;
  const completed = completedCredits(states);
  return {
    title: "Academic Results Summary", name: "uiu-results" + (batch ? "-batch-" + batch : ""),
    program: programName || record.program, batch, major, date,
    note: record.source === "ucam" ? "Unofficial summary generated from imported UCAM data"
      : record.source === "paste" ? "Unofficial summary generated from pasted results" : "Unofficial summary generated from your records on this device",
    figures: [
      ["Completed credits", required ? `${completed} / ${required}` : String(completed)],
      [retaking ? "Running credits, including retakes" : "Running credits", String(sumCredits(running))],
      [replanning ? "Planned credits, including retakes" : "Planned credits", String(sumCredits(plannedCredits))],
      ...(cgpa == null ? [] : [[estimated ? "Estimated CGPA" : "CGPA", cgpa.toFixed(2)]])
    ],
    groups: [...groups.values()].sort((a, b) => Number(!a.term) - Number(!b.term) || a.term.localeCompare(b.term))
  };
}

export const resultCells = ({ code, name, credits, grade, point, status }) => [code, name, credits, grade, point, status];
export const displayResultCells = row => resultCells({ ...row, point: row.point?.toFixed(2) });

export function resultsCsv({ groups }) {
  const rows = groups.flatMap(({ term, rows }) => rows.map(row => [term, ...resultCells(row)]));
  return spreadsheetCsv([CSV_COLUMNS, ...rows]);
}

function markdownCell(value) {
  return String(value ?? "").replace(/\s*[\r\n]+\s*/g, " ").replace(/[&<>]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char])
    .replace(/[\\|`*_~[\]#!]/g, "\\$&");
}

const markdownRow = row => "| " + row.map(markdownCell).join(" | ") + " |";

export function resultsMarkdown({ title, program, batch, major, date, note, figures, groups }) {
  const facts = [program, batch && `Batch ${batch}`, major && `Major: ${major}`, date && `Generated ${date}`].filter(Boolean).map(markdownCell);
  const summary = figures.map(([label, value]) => `- **${label}:** ${markdownCell(value)}`);
  const sections = groups.flatMap(({ label, gpa, rows }) => [
    "## " + markdownCell(label), "", ...(gpa == null ? [] : [`Estimated trimester GPA: ${gpa.toFixed(2)}`, ""]),
    markdownRow(RESULT_COLUMNS), "| --- | --- | ---: | --- | ---: | --- |",
    ...rows.map(row => markdownRow(displayResultCells(row))), ""
  ]);
  return [`# ${title}`, "", facts.join(" · "), "", note + ".", "", ...summary, "", ...sections].join("\n");
}
