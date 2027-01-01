// One transcript model for the Results print sheet, Markdown and CSV.
import { normalizeCourse } from "./catalog.js";
import { spreadsheetCsv } from "./csv.js";
import { sumCredits } from "./curriculum.js";
import { isStarted } from "./eligibility.js";
import { cgpaLabel, gradeAverages, gradePoint, termGpaLabel } from "./grading.js";
import { attemptStatus, completedCredits, markedTotals } from "./record.js";
import { isTerm, termName, termNumber } from "./term.js";
import { dateStamp } from "./time.js";
import { plural } from "./words.js";

export const RESULT_COLUMNS = ["Course ID", "Course Name", "Credit", "Grade", "Grade Point", "Status"];
const CSV_COLUMNS = ["Trimester", "Course Code", "Course Name", "Credits", "Grade", "Point", "Status"];
const GRADED = new Set(["Completed", "Failed"]);

/** Where the results come from, in one line: UCAM only, UCAM and marked courses, or only what the student typed or marked. */
export function sourceLine(record, states) {
  const { courses, credits, grades } = markedTotals(states);
  const marked = courses && (credits ? plural(credits, "credit") : plural(courses, "course")) + " marked manually" + (grades ? `, ${plural(grades, "grade")} added manually` : "");
  const from = !record.attempts.length ? "" : record.source === "ucam" ? "UCAM Course History" : "Pasted Course History";
  return "Source: " + ([from, marked].filter(Boolean).join(" + ") || "My plan");
}

/** details: [["Student name", "…"], ...], only what the student chose to include. */
export function resultsReport({ record, states, catalog, program, programName, profileBatch, major = "", planned = [], planTerm = "",
  details = [], creditsOf = code => normalizeCourse(catalog[code]).credits, nameOf = code => normalizeCourse(catalog[code]).name, date = dateStamp() }) {
  const batch = record.batch || (isTerm(profileBatch) ? profileBatch : "");
  const averages = gradeAverages(states, record, creditsOf);
  const { terms, cgpa } = averages;
  const ordinal = term => program?.termName ? 0 : termNumber(batch, term);
  const groups = new Map();
  const gpaOf = term => terms.has(term) ? { label: termGpaLabel(terms.get(term)), value: terms.get(term).gpa.toFixed(2) } : null;
  const addRow = (term, row, fallback) => {
    const key = term || fallback;
    if (!groups.has(key)) {
      const number = ordinal(term);
      const label = term ? [number && `Trimester ${number}`, `${termName(term)} (${term})`].filter(Boolean).join(" · ") : fallback;
      groups.set(key, { term, label, gpa: gpaOf(term), rows: [] });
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
    if (own.marked) addRow("", { code, name: nameOf(code), credits: own.credits ?? creditsOf(code), grade: own.grade, point: gradePoint(own), status: marked }, marked);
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
  const completed = completedCredits(states, record);
  const failed = record.attempts.some(attempt => attemptStatus(attempt) === "Failed");
  return {
    title: "Academic Results Summary", name: "uiu-results" + (batch ? "-batch-" + batch : ""),
    program: programName || record.program, batch, major, date,
    details, note: "Unofficial summary", source: sourceLine(record, states),
    figures: [
      // UCAM's own total has no marked courses, and it counts an F. So it is made up like the completed credits, and its label says why it is higher.
      ["Completed credits", required ? `${completed} / ${required}` : String(completed)],
      [retaking ? "Running credits, including retakes" : "Running credits", String(sumCredits(running))],
      [replanning ? "Planned credits, including retakes" : "Planned credits", String(sumCredits(plannedCredits))],
      ...(record.attemptedCredits ? [[failed ? "Attempted credits, including failed" : "Attempted credits", String(sumCredits([record.attemptedCredits, markedTotals(states).credits]))]] : []),
      ...(cgpa == null ? [] : [[cgpaLabel(averages), cgpa.toFixed(2)]])
    ].filter(([label, value]) => parseFloat(value) > 0 || label.includes("CGPA")), // a count of nothing says nothing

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

export function resultsMarkdown({ title, program, batch, major, date, details = [], note, source, figures, groups }) {
  const facts = [program, batch && `Batch ${batch}`, major && `Major: ${major}`, date && `Generated ${date}`].filter(Boolean).map(markdownCell);
  const summary = figures.map(([label, value]) => `- **${label}:** ${markdownCell(value)}`);
  const sections = groups.flatMap(({ label, gpa, rows }) => [
    "## " + markdownCell(label), "", ...(gpa == null ? [] : [`${gpa.label}: ${gpa.value}`, ""]),
    markdownRow(RESULT_COLUMNS), "| --- | --- | ---: | --- | ---: | --- |",
    ...rows.map(row => markdownRow(displayResultCells(row))), ""
  ]);
  return [`# ${title}`, "", facts.join(" · "), "", ...details.flatMap(([label, value]) => [`${label}: ${markdownCell(value)}`, ""]), note + ".", "", markdownCell(source), "", ...summary, "", ...sections].join("\n");
}
