// Reads the class schedule from UCAM's Student Home page, the taken courses from its Pre Advising page or the results from
// its Result History page, after the student asks for it. These pages also show personal details, so only the table and the
// few labels a feature needs are read, by id.
// The find functions only say where a table is, for the buttons above it. They look at ids and column titles, never at the rows
// below, unless they are passed everyRow. Only the read functions do that, after the student's click.
import { isCourseCode } from "./catalog.js";
import { cleanTaken } from "./course-plan.js";
import { cleanExams } from "./exam-records.js";
import { cellText, everyRow, headingRows, plainTables } from "./page-text.js";
import { cleanResults, cleanStudent, plainNumber, readResultRows, readSummary, resultColumns, withMissed } from "./record.js";
import { isTerm, parseTerm } from "./term.js";
import { parseWeekday } from "./time.js";

export const UCAM_HOST = "ucam.uiu.ac.bd";
export const UCAM_PATTERN = `*://${UCAM_HOST}/*`;
// Not the bare address: that one is the sign-in form. This one is the home page, and only leads to the form when signed out.
export const UCAM_HOME = `https://${UCAM_HOST}/Security/StudentHome.aspx`;

const TABLE_ID = "ctl00_MainContainer_Class_Schedule";
const TERM_ID = "ctl00_lblCurrent";
const TAKEN_ID = "ctl00_MainContainer_gvTakenCourse";
const OFFERED_ID = "ctl00_MainContainer_gvCoursePreRegistration";
const OPEN_REQUEST_ID = "ctl00_MainContainer_gvCourseOpen";
const TAKEN_TERM_ID = "ctl00_lblRegistration";
const RESULTS_ID = "ctl00_MainContainer_gvRegisteredCourse";
const WAIVED_ID = "ctl00_MainContainer_gvWaiVeredCourse";
const SUMMARY_ID = "ctl00_MainContainer_gvResult";
const LABEL_IDS = {
  program: "ctl00_MainContainer_lblStudentProgram", batch: "ctl00_MainContainer_lblStudentBatch", degreeCredits: "ctl00_MainContainer_lblDegreeReq",
  cgpa: "ctl00_MainContainer_lblCGPA", completedCredits: "ctl00_MainContainer_lblCompletedCr", attemptedCredits: "ctl00_MainContainer_lblAttemptedCr",
  waivedCredits: "ctl00_MainContainer_lblWaivedTransferCr", name: "ctl00_MainContainer_lblStudentName"
};
const STUDENT_ID = "ctl00_MainContainer_txtStudentId"; // a box that only shows the ID
const COURSE_CELL = /^[A-Z]{2,5}\s*\d{3,4}[A-Z]?\s*\([\w-]+\)$/i;
const MAX_CAPTURE = 20_000;

export const isUcam = url => /^https?:\/\/ucam\.uiu\.ac\.bd\//i.test(url ?? "");
export const isUcamHome = url => isUcam(url) && /\/StudentHome\.aspx$/i.test(new URL(url).pathname);
export const isRegistrationHome = url => isUcam(url) && /\/RegistrationHome\.aspx$/i.test(new URL(url).pathname);
export const isPreAdvising = url => isUcam(url) && /\/PreAdvising\.aspx$/i.test(new URL(url).pathname);
export const isOpenRequest = url => isUcam(url) && /\/CourseOpenRequestStudent\.aspx$/i.test(new URL(url).pathname);
export const isExamRoutine = url => isUcam(url) && /\/ExamRoutineViewer\.aspx$/i.test(new URL(url).pathname);
export const isCourseHistory = url => isUcam(url) && /\/StudentCourseHistory\.aspx$/i.test(new URL(url).pathname);

/** Only says whether a sign-in form is there. Its fields are never read. */
export const hasSignIn = doc => !!doc.querySelector('input[type="password"]');

/** The address of UCAM's own menu link to a page, or "". isPage: one of the functions above */
export const menuLink = (doc, isPage) => [...doc.querySelectorAll("a[href]")].map(({ href }) => href).find(isPage) ?? "";

const readRows = table => [...table.rows].map(row => ({ title: row.title, cells: [...row.cells].map(cellText) }));

const looksLikeSchedule = rows => rows.some(({ cells }) => cells.length === 1 && parseWeekday(cells[0])) &&
  rows.some(({ cells }) => COURSE_CELL.test(cells[0] ?? ""));

/** The schedule table by its id. It has no column titles to recognize it by. */
export const findSchedule = doc => doc.getElementById(TABLE_ID);

/** { status: "ok", term, text, titles }, or { status: "signed-out" | "other-page" | "not-found" }. */
export function readSchedule(doc) {
  // If UCAM ever renames the table, the first one that looks like a schedule is used.
  const table = findSchedule(doc) ?? plainTables(doc).find(item => looksLikeSchedule(readRows(item)));
  if (!table) {
    if (hasSignIn(doc)) return { status: "signed-out" };
    return { status: isUcamHome(doc.location?.href) ? "not-found" : "other-page" };
  }
  const rows = readRows(table);
  const titles = {};
  for (const { title, cells } of rows) if (title && COURSE_CELL.test(cells[0] ?? "")) titles[cells[0].replace(/\s*\(.*$/, "")] = title;
  return {
    status: "ok",
    term: parseTerm(doc.getElementById(TERM_ID)?.textContent),
    text: rows.map(({ cells }) => cells.join("\t")).join("\n"),
    titles
  };
}

/** Where Code, Title and Credits stand in a header row, and which list of courses it heads, or null when it is neither. */
export function advisingColumns(cells) {
  const find = pattern => cells.findIndex(cell => pattern.test(cell));
  const columns = { code: find(/\bcode\b/i), title: find(/\b(title|name)\b/i), credits: find(/\bcredits?\b/i) };
  if (columns.code < 0 || columns.title < 0) return null;
  // Every list has these columns. Courses to take or request have an Action column, Taken Courses has a Grade instead.
  const list = find(/\baction\b/i) >= 0 ? "offered" : find(/\bgrade\b/i) >= 0 ? "taken" : "";
  return list ? { list, ...columns } : null;
}

const rowColumns = row => advisingColumns([...row.cells].map(cellText));

/** A list of courses: by its id, or the first table with its header if UCAM ever renames it. */
function findList(doc, ids, list, rowsOf) {
  const fits = table => rowsOf(table).some(row => rowColumns(row)?.list === list);
  const table = ids.map(id => doc.getElementById(id)).find(Boolean) ?? plainTables(doc).find(fits);
  return table && fits(table) ? table : null;
}

export const findTaken = (doc, rowsOf = headingRows) => findList(doc, [TAKEN_ID], "taken", rowsOf);
/** The courses to choose from on Pre Advising, or to ask for on Course Open Request. */
export const findOffered = doc => findList(doc, [OFFERED_ID, OPEN_REQUEST_ID], "offered", headingRows);

/** The rows under the header of a list: { columns, rows }. */
function listRows(table) {
  const rows = [...table.rows];
  const header = rows.findIndex(rowColumns);
  return { columns: rowColumns(rows[header]), rows: rows.slice(header + 1) };
}

/** The courses of a list with the cell of their title: [{ code, cell }]. No table gives []. */
export function listedCourses(table) {
  if (!table) return [];
  const { columns, rows } = listRows(table);
  return rows.filter(row => row.cells[columns.code] && row.cells[columns.title])
    .map(row => ({ code: cellText(row.cells[columns.code]), cell: row.cells[columns.title] })).filter(({ code }) => code);
}

/** { status: "ok", kind: "plan", term, courses }, or { status: "signed-out" | "other-page" | "empty" }. */
export function readTaken(doc) {
  const table = findTaken(doc, everyRow);
  if (!table) {
    if (hasSignIn(doc)) return { status: "signed-out" };
    return { status: isPreAdvising(doc.location?.href) ? "empty" : "other-page" };
  }
  const { columns, rows } = listRows(table);
  const cell = (row, column) => column >= 0 && row.cells[column] ? cellText(row.cells[column]) : "";
  const missed = rows.filter(row => {
    const code = cell(row, columns.code);
    return row.cells.length > Math.max(columns.code, columns.title) && (code || cell(row, columns.title)) && !isCourseCode(code) && !/^(?:grand\s+)?total\b/i.test(code || cell(row, columns.title));
  }).length;
  const taken = cleanTaken({
    term: parseTerm(doc.getElementById(TAKEN_TERM_ID)?.textContent),
    courses: rows.map(row =>
      ({ code: cell(row, columns.code), title: cell(row, columns.title), credits: parseFloat(cell(row, columns.credits)) }))
  });
  return taken ? { status: "ok", kind: "plan", ...taken, ...withMissed(missed) } : { status: "empty" };
}

const tableCells = (table, rowsOf = everyRow) => (table ? rowsOf(table) : []).map(row => [...row.cells].map(cellText));
const isResults = (table, rowsOf) => tableCells(table, rowsOf).some(cells => (resultColumns(cells)?.grade ?? -1) >= 0);

/** The table of results: by its id, or the first table with "Course ID" and "Grade" in its header if UCAM ever renames it. */
export function findResults(doc, rowsOf = headingRows) {
  const table = doc.getElementById(RESULTS_ID) ?? plainTables(doc).find(item => isResults(item, rowsOf));
  return table && isResults(table, rowsOf) ? table : null;
}

/** { status: "ok", kind: "results", and what cleanResults gives, student: see cleanStudent }, or { status: "signed-out" | "other-page" | "empty" }. */
export function readResults(doc) {
  const table = findResults(doc, everyRow);
  if (!table) {
    if (hasSignIn(doc)) return { status: "signed-out" };
    return { status: isCourseHistory(doc.location?.href) ? "empty" : "other-page" };
  }
  const label = name => doc.getElementById(LABEL_IDS[name])?.textContent.trim() ?? "";
  const summary = readSummary(tableCells(doc.getElementById(SUMMARY_ID)));
  // Waived and transferred courses are read only when their table names a "Course ID" column.
  const waivedRows = tableCells(doc.getElementById(WAIVED_ID));
  const own = readResultRows(tableCells(table));
  const waived = waivedRows.some(resultColumns) ? readResultRows(waivedRows, { waived: true }) : { attempts: [], missed: 0 };
  const results = cleanResults({
    program: label("program"), batch: parseTerm(label("batch")) || label("batch").match(/^\d{3}\b/)?.[0], degreeCredits: parseFloat(label("degreeCredits")),
    ...Object.fromEntries(["completedCredits", "attemptedCredits", "waivedCredits"].map(name => [name, plainNumber(label(name))])),
    cgpa: plainNumber(label("cgpa")) ?? summary.cgpa, terms: summary.terms,
    attempts: [...own.attempts, ...waived.attempts]
  });
  const student = cleanStudent({ name: label("name"), id: doc.getElementById(STUDENT_ID)?.value?.trim() });
  return results ? { status: "ok", kind: "results", ...results, ...withMissed(own.missed + waived.missed), ...(student && { student }) } : { status: "empty" };
}

/** A capture saved for the review, or null when it is not usable. One with kind "plan" holds taken courses, "results" a course history, "exams" an exam routine. */
export function cleanCapture(value) {
  if (value?.kind === "results") {
    const results = cleanResults(value);
    const student = cleanStudent(value.student);
    return results && { kind: "results", ...results, ...withMissed(value.missed), ...(student && { student }) };
  }
  if (value?.kind === "plan") {
    const taken = cleanTaken(value);
    return taken && { kind: "plan", ...taken, ...withMissed(value.missed) };
  }
  if (value?.kind === "exams") {
    const records = cleanExams(value.records);
    return records.exams.length ? { kind: "exams", records, skipped: withMissed(value.skipped).missed ?? 0 } : null;
  }
  if (typeof value?.text !== "string" || !value.text.trim() || value.text.length > MAX_CAPTURE) return null;
  const titles = Object.entries(value.titles ?? {}).filter(([, title]) => typeof title === "string").slice(0, 40);
  return {
    term: isTerm(value.term) ? value.term : "",
    text: value.text,
    titles: Object.fromEntries(titles.map(([code, title]) => [code.slice(0, 20), title.slice(0, 120)]))
  };
}
