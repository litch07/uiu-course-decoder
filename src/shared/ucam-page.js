// Reads the class schedule from UCAM's Student Home page, the taken courses from its Pre Advising page or the results from
// its Result History page, after the student asks for it. These pages also show personal details, so only the table and the
// few labels a feature needs are read, by id.
import { cleanTaken } from "./course-plan.js";
import { cellText } from "./page-text.js";
import { cleanResults, readAttempts, resultColumns } from "./record.js";
import { isTerm, parseTerm } from "./term.js";
import { parseWeekday } from "./time.js";

export const UCAM_PATTERN = "*://ucam.uiu.ac.bd/*";
export const UCAM_HOME = "https://ucam.uiu.ac.bd/";

const TABLE_ID = "ctl00_MainContainer_Class_Schedule";
const TERM_ID = "ctl00_lblCurrent";
const TAKEN_ID = "ctl00_MainContainer_gvTakenCourse";
const OFFERED_ID = "ctl00_MainContainer_gvCoursePreRegistration";
const OPEN_REQUEST_ID = "ctl00_MainContainer_gvCourseOpen";
const TAKEN_TERM_ID = "ctl00_lblRegistration";
const RESULTS_ID = "ctl00_MainContainer_gvRegisteredCourse";
const WAIVED_ID = "ctl00_MainContainer_gvWaiVeredCourse";
const LABEL_IDS = { program: "ctl00_MainContainer_lblStudentProgram", batch: "ctl00_MainContainer_lblStudentBatch", degreeCredits: "ctl00_MainContainer_lblDegreeReq" };
const COURSE_CELL = /^[A-Z]{2,5}\s*\d{3,4}[A-Z]?\s*\([\w-]+\)$/i;
const MAX_CAPTURE = 20_000;

export const isUcam = url => /^https?:\/\/ucam\.uiu\.ac\.bd\//i.test(url ?? "");
export const isUcamHome = url => isUcam(url) && /\/StudentHome\.aspx$/i.test(new URL(url).pathname);
export const isPreAdvising = url => isUcam(url) && /\/PreAdvising\.aspx$/i.test(new URL(url).pathname);
export const isOpenRequest = url => isUcam(url) && /\/CourseOpenRequestStudent\.aspx$/i.test(new URL(url).pathname);
export const isCourseHistory = url => isUcam(url) && /\/StudentCourseHistory\.aspx$/i.test(new URL(url).pathname);

const readRows = table => [...table.rows].map(row => ({ title: row.title, cells: [...row.cells].map(cellText) }));

const looksLikeSchedule = rows => rows.some(({ cells }) => cells.length === 1 && parseWeekday(cells[0])) &&
  rows.some(({ cells }) => COURSE_CELL.test(cells[0] ?? ""));

/** The schedule table: by its id, or the first table that looks like one if UCAM ever renames it. */
export function findSchedule(doc) {
  const named = doc.getElementById(TABLE_ID);
  if (named) return named;
  return [...doc.querySelectorAll("table")].find(table => !table.querySelector("table") && looksLikeSchedule(readRows(table))) ?? null;
}

/** { status: "ok", term, text, titles }, or { status: "signed-out" | "other-page" | "not-found" }. */
export function readSchedule(doc) {
  const table = findSchedule(doc);
  if (!table) {
    // Only checks that a login form is there. Its fields are never read.
    if (doc.querySelector('input[type="password"]')) return { status: "signed-out" };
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
function findList(doc, ids, list) {
  const fits = table => [...table.rows].some(row => rowColumns(row)?.list === list);
  const table = ids.map(id => doc.getElementById(id)).find(Boolean) ?? [...doc.querySelectorAll("table")].find(item => !item.querySelector("table") && fits(item));
  return table && fits(table) ? table : null;
}

export const findTaken = doc => findList(doc, [TAKEN_ID], "taken");
/** The courses to choose from on Pre Advising, or to ask for on Course Open Request. */
export const findOffered = doc => findList(doc, [OFFERED_ID, OPEN_REQUEST_ID], "offered");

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
  const table = findTaken(doc);
  if (!table) {
    if (doc.querySelector('input[type="password"]')) return { status: "signed-out" };
    return { status: isPreAdvising(doc.location?.href) ? "empty" : "other-page" };
  }
  const { columns, rows } = listRows(table);
  const cell = (row, column) => column >= 0 && row.cells[column] ? cellText(row.cells[column]) : "";
  const taken = cleanTaken({
    term: parseTerm(doc.getElementById(TAKEN_TERM_ID)?.textContent),
    courses: rows.map(row =>
      ({ code: cell(row, columns.code), title: cell(row, columns.title), credits: parseFloat(cell(row, columns.credits)) }))
  });
  return taken ? { status: "ok", kind: "plan", ...taken } : { status: "empty" };
}

const tableCells = table => [...table.rows].map(row => [...row.cells].map(cellText));
const isResults = table => tableCells(table).some(cells => (resultColumns(cells)?.grade ?? -1) >= 0);

/** The table of results: by its id, or the first table with "Course ID" and "Grade" in its header if UCAM ever renames it. */
export function findResults(doc) {
  const table = doc.getElementById(RESULTS_ID) ?? [...doc.querySelectorAll("table")].find(item => !item.querySelector("table") && isResults(item));
  return table && isResults(table) ? table : null;
}

/** { status: "ok", kind: "results", program, batch, degreeCredits, attempts }, or { status: "signed-out" | "other-page" | "empty" }. */
export function readResults(doc) {
  const table = findResults(doc);
  if (!table) {
    if (doc.querySelector('input[type="password"]')) return { status: "signed-out" };
    return { status: isCourseHistory(doc.location?.href) ? "empty" : "other-page" };
  }
  const label = name => doc.getElementById(LABEL_IDS[name])?.textContent.trim() ?? "";
  const waived = doc.getElementById(WAIVED_ID);
  // Waived and transferred courses are read only when their table names a "Course ID" column.
  const waivedRows = waived ? tableCells(waived) : [];
  const results = cleanResults({
    program: label("program"), batch: parseTerm(label("batch")) || label("batch").match(/^\d{3}\b/)?.[0], degreeCredits: parseFloat(label("degreeCredits")),
    attempts: [...readAttempts(tableCells(table)), ...(waivedRows.some(resultColumns) ? readAttempts(waivedRows, { waived: true }) : [])]
  });
  return results ? { status: "ok", kind: "results", ...results } : { status: "empty" };
}

/** A capture saved for the review, or null when it is not usable. One with kind "plan" holds taken courses, "results" a course history. */
export function cleanCapture(value) {
  if (value?.kind === "results") {
    const results = cleanResults(value);
    return results && { kind: "results", ...results };
  }
  if (value?.kind === "plan") {
    const taken = cleanTaken(value);
    return taken && { kind: "plan", ...taken };
  }
  if (typeof value?.text !== "string" || !value.text.trim() || value.text.length > MAX_CAPTURE) return null;
  const titles = Object.entries(value.titles ?? {}).filter(([, title]) => typeof title === "string").slice(0, 40);
  return {
    term: isTerm(value.term) ? value.term : "",
    text: value.text,
    titles: Object.fromEntries(titles.map(([code, title]) => [code.slice(0, 20), title.slice(0, 120)]))
  };
}
