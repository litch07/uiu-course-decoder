// The results from UCAM's Result History page and the courses a student marked as done. Pure functions.
//
// record:  { loadedAt, source, program, batch, degreeCredits, attempts, marked: [code] }, and only when they are there:
//          UCAM's own figures (see OFFICIAL and terms) and markedGrades: { code: grade }, the grades a student gave to marked courses
// attempt: { term, code, title, credits, grade, status }  one for each time a course was taken, codes as UCAM prints them
// status is "running", "dropped", "withdrawn", "waived" or "". A source grade point is optional.
import { courseCode, findCode, isCourseCode } from "./catalog.js";
import { cleanCodes, cleanRecord } from "./course-records.js";
import { sumCredits } from "./curriculum.js";
import { isTerm, parseTerm, termName } from "./term.js";

export const RECORD_SOURCES = ["ucam", "paste"];
const MAX_ATTEMPTS = 200;
const PASSED = /^(?:[ABC][+-]?|D\+?)$/;
const STATUSES = ["running", "dropped", "withdrawn", "waived"];

const text = (value, max) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
const positive = value => Number.isFinite(value) && value > 0 ? value : null;
const isCgpa = value => Number.isFinite(value) && value >= 0 && value <= 4;
const isCredits = value => Number.isFinite(value) && value >= 0 && value < 1000;

/** What UCAM says about the whole degree, and how each figure is checked. One that is missing or broken is left out. */
const OFFICIAL = { cgpa: isCgpa, completedCredits: isCredits, attemptedCredits: isCredits, waivedCredits: isCredits };

/** A grade that passes a course, the only kind a marked course can have. */
export const isPass = grade => PASSED.test(grade);

/** UCAM's credits and GPA of each trimester: { "243": { credits, gpa, cgpa? } }, or null. */
function cleanTerms(value) {
  const terms = Object.entries(value && typeof value === "object" ? value : {}).filter(([term, own]) => isTerm(term) && isCredits(own?.credits) && isCgpa(own?.gpa));
  return terms.length ? Object.fromEntries(terms.map(([term, { credits, gpa, cgpa }]) => [term, { credits, gpa, ...(isCgpa(cgpa) && { cgpa }) }])) : null;
}

/** UCAM's own figures in a record or in what was read. */
export function officialFigures(value) {
  const terms = cleanTerms(value?.terms);
  return { ...Object.fromEntries(Object.entries(OFFICIAL).filter(([name, usable]) => usable(value?.[name])).map(([name]) => [name, value[name]])), ...(terms && { terms }) };
}

/** The student's name and ID as UCAM shows them: { name, id }, or null. Kept apart from the results and only for exports. false is stored when they left them out. */
export function cleanStudent(value) {
  const student = { name: text(value?.name, 80), id: /^\d{6,20}$/.test(value?.id) ? value.id : "" };
  return student.name || student.id ? student : null;
}

/** "name and student ID", or the one that UCAM shows */
export const studentWords = ({ name, id }) => [name && "name", id && "student ID"].filter(Boolean).join(" and ");

function cleanAttempt(value) {
  const { title, credits } = cleanRecord(value);
  const grade = text(value.grade, 20);
  const point = value.point;
  return {
    term: isTerm(value.term) ? value.term : "", code: courseCode(value.code), title, credits, grade,
    ...(Number.isFinite(point) && point >= 0 && { point }),
    status: STATUSES.includes(value.status) ? value.status : grade === "W" ? "withdrawn" : ""
  };
}

/** The stored record, cleaned. Missing or broken data gives an empty one. */
export function cleanAcademicRecord(value) {
  const attempts = (Array.isArray(value?.attempts) ? value.attempts : []).filter(item => isCourseCode(item?.code ?? "")).slice(0, MAX_ATTEMPTS).map(cleanAttempt);
  const marked = cleanCodes(value?.marked);
  const grades = marked.filter(code => isPass(value.markedGrades?.[code])).map(code => [code, value.markedGrades[code]]);
  return {
    loadedAt: attempts.length ? positive(value.loadedAt) ?? 0 : 0,
    source: attempts.length && RECORD_SOURCES.includes(value.source) ? value.source : "",
    program: text(value?.program, 60), batch: isTerm(value?.batch) ? value.batch : "", degreeCredits: positive(value?.degreeCredits),
    ...(attempts.length && officialFigures(value)), attempts, marked, ...(grades.length && { markedGrades: Object.fromEntries(grades) })
  };
}

/** There is something to compare courses with. */
export const hasRecord = record => record.attempts.length > 0 || record.marked.length > 0;

/* ---------- Reading UCAM's table ---------- */

/** Where the columns of Result History stand in a header row, or null when it is not that header. */
export function resultColumns(cells) {
  const find = pattern => cells.findIndex(cell => pattern.test(cell));
  const columns = {
    code: find(/\bcourse\s*(?:id|code)\b/i), term: find(/\b(?:trimester|semester|term)\b/i), title: find(/\b(?:name|title)\b/i),
    credits: find(/\bcredits?\b/i), grade: find(/^(?!.*\bpoints?\b).*\bgrade\b/i), point: find(/^(?:grade\s+)?points?$/i), status: find(/\bstatus\b/i)
  };
  return columns.code < 0 ? null : columns;
}

const DEFAULT_COLUMNS = { term: 0, code: 1, title: 2, credits: 3, grade: 4, point: 5, status: 6 };

function readStatus(value) {
  if (/running/i.test(value)) return "running";
  if (/withdr/i.test(value)) return "withdrawn";
  return /^dp\b|drop/i.test(value) ? "dropped" : "";
}

/** The attempts in a table: rows of cell texts, with or without the header. waived: the table of waived and transferred courses. */
export const readAttempts = (rows, options) => readResultRows(rows, options).attempts;

/** The same with missed: how many rows name a trimester or a course but could not be read. */
export function readResultRows(rows, { waived = false } = {}) {
  let missed = 0;
  const header = rows.findIndex(cells => resultColumns(cells));
  const columns = header < 0 ? DEFAULT_COLUMNS : resultColumns(rows[header]);
  const attempts = rows.slice(header + 1).flatMap(cells => {
    const cell = name => columns[name] >= 0 ? (cells[columns[name]] ?? "").trim() : "";
    if (!isCourseCode(cell("code")) || (header < 0 && !isTerm(cell("term")))) {
      const names = [cell("code"), cell("title")].filter(text => text && !/^[\d.]+$/.test(text)).length;
      if (!resultColumns(cells) && (names === 2 || (names && isTerm(cell("term").slice(0, 3))))) missed++;
      return [];
    }
    const status = waived ? "waived" : readStatus(cell("status"));
    const term = cell("term").match(/^\d{3}\b/)?.[0] ?? "";
    // An unknown status without a grade is kept as written, so the student sees it.
    return [cleanAttempt({ term, code: cell("code"), title: cell("title"), credits: parseFloat(cell("credits")),
      point: cell("point") ? Number(cell("point")) : undefined, grade: cell("grade").toUpperCase() || (status ? "" : cell("status")), status })];
  });
  return { attempts, missed };
}

const PLAIN_ROW = /^(\d{3})\s+([A-Z]{2,5}\s*\d{3,4}[A-Z]?)\s+(.+?)\s+(\d+(?:\.\d+)?)(?:\s+([A-FIW][+-]?))?(?:\s+(\d(?:\.\d+)?))?(?:\s+(Dp|Withdraw\w*|Running Course))?$/i;

/** A line without tabs that is meant as a result. */
const LIKE_ROW = /\b[A-Z]{2,5}\s?\d{3,4}[A-Z]?\b/;

/** What a reader adds when it could not read some rows: { missed }, or nothing. */
export const withMissed = missed => Number.isInteger(missed) && missed > 0 ? { missed } : {};

/** The copied Result History table, or null when the text holds no results. */
export function parseResults(value) {
  const lines = String(value).split(/\r?\n/).map(line => line.trim() && line);
  const rows = lines.map(line => line.includes("\t") ? line.split("\t").map(cell => cell.trim())
    : (line.trim().match(PLAIN_ROW) ?? []).slice(1).map(cell => cell ?? "")).filter(cells => cells.length > 1);
  const { attempts, missed } = readResultRows(rows);
  const plain = lines.filter(line => !line.includes("\t") && LIKE_ROW.test(line) && !PLAIN_ROW.test(line.trim())).length;
  const more = Math.max(0, attempts.length - MAX_ATTEMPTS);
  return attempts.length ? { program: "", batch: "", degreeCredits: null, attempts: attempts.slice(0, MAX_ATTEMPTS), ...withMissed(missed + plain + more) } : null;
}

/** Results read from UCAM or pasted, with only usable values, or null. */
export function cleanResults(value) {
  const { program, batch, degreeCredits, attempts, ...rest } = cleanAcademicRecord(value);
  return attempts.length ? { program, batch, degreeCredits, ...officialFigures(rest), attempts } : null;
}

/** A cell or label that holds only a number, or undefined. */
export const plainNumber = value => /^\d+(?:\.\d+)?$/.test(value?.trim() ?? "") ? Number(value) : undefined;

/**
 * UCAM's trimester summary: { cgpa, terms }, the newest cumulative GPA and the credits and GPA of each trimester.
 * UCAM shows every figure twice, for probation and for the transcript. Only those of the transcript are read, or columns that name neither.
 */
export function readSummary(rows) {
  const names = { term: /^(?:trimester|semester|term)$/i, credits: /^credits?(?:\s*\(transcript\))?$/i,
    gpa: /^gpa(?:\s*\(transcript\))?$/i, cgpa: /^cgpa(?:\s*\(transcript\))?$/i };
  const columnsOf = cells => Object.fromEntries(Object.entries(names).map(([name, pattern]) => [name, cells.findIndex(cell => pattern.test(cell.trim()))]));
  const header = rows.findIndex(cells => { const { term, gpa, cgpa } = columnsOf(cells); return term >= 0 && (gpa >= 0 || cgpa >= 0); });
  if (header < 0) return { cgpa: undefined, terms: null };
  const columns = columnsOf(rows[header]);
  const found = rows.slice(header + 1).flatMap(cells => {
    const term = parseTerm(cells[columns.term]) || cells[columns.term]?.match(/^\d{2}[123]\b/)?.[0];
    const number = name => plainNumber(cells[columns[name]]);
    return term ? [{ term, credits: number("credits"), gpa: number("gpa"), cgpa: number("cgpa") }] : [];
  }).sort((a, b) => a.term.localeCompare(b.term));
  return { cgpa: found.findLast(({ cgpa }) => isCgpa(cgpa))?.cgpa, terms: cleanTerms(Object.fromEntries(found.map(({ term, ...own }) => [term, own]))) };
}

/* ---------- What the attempts mean ---------- */

/** Failed, withdrawn, dropped and unknown grades do not count. A pass counts, even while the course is taken again. */
function stateOf(attempts) {
  const has = check => attempts.some(check);
  if (has(({ status, grade }) => status === "waived" || (!status && PASSED.test(grade)))) return "done";
  if (has(({ status }) => status === "running")) return "running";
  if (has(({ grade }) => grade === "F")) return "failed";
  return attempts.findLast(({ status }) => status === "withdrawn" || status === "dropped")?.status ?? "other";
}

/**
 * Every course of the record under its current code:
 * { code: { state: "done" | "running" | "failed" | "withdrawn" | "dropped" | "other", retaking, marked, title, credits, attempts } }
 * marked: the student said so, because the results do not have the course. grade: only then, when the student gave one
 */
export function courseStates(record, catalog = {}, aliases = {}) {
  const groups = new Map();
  for (const attempt of record.attempts) {
    const code = findCode(attempt.code, catalog, aliases) || attempt.code;
    groups.set(code, [...(groups.get(code) ?? []), attempt]);
  }
  const states = {};
  for (const [code, attempts] of groups) {
    const state = stateOf(attempts);
    states[code] = { state, marked: false, attempts, retaking: state === "done" && attempts.some(({ status }) => status === "running"),
      title: attempts.at(-1).title, credits: attempts.findLast(({ credits }) => credits)?.credits ?? null };
  }
  for (const code of record.marked) {
    const grade = record.markedGrades?.[code];
    states[code] ??= { state: "done", marked: true, attempts: [], retaking: false, title: "", credits: catalog[code]?.credits ?? null, ...(grade && { grade }) };
  }
  return states;
}

const creditsOfAll = items => sumCredits(items.map(({ credits }) => credits ?? 0));

/** Credits of the courses that are done, each counted once. record: UCAM's own total comes first, with the marked courses on top. */
export function completedCredits(states, record = null) {
  const done = Object.values(states).filter(({ state }) => state === "done");
  return record?.completedCredits == null ? creditsOfAll(done) : sumCredits([record.completedCredits, creditsOfAll(done.filter(({ marked }) => marked))]);
}

/** What the student marked: { courses, credits, grades }, how many of each. Courses that UCAM has are not in it. */
export function markedTotals(states) {
  const marked = Object.values(states).filter(item => item.marked);
  return { courses: marked.length, credits: creditsOfAll(marked), grades: marked.filter(({ grade }) => grade).length };
}

/** "Fall 2024: F, Spring 2025: B+" */
export const attemptText = ({ term, grade, status }) => [termName(term),
  { running: "running", dropped: "dropped", withdrawn: "withdrawn", waived: "waived" }[status] ?? (grade || "no grade yet")].filter(Boolean).join(": ");

export const STATE_LABELS = { done: "Completed", running: "Running", failed: "Failed", withdrawn: "Withdrawn", dropped: "Dropped", other: "Other" };
export const stateLabel = ({ state, retaking }) => retaking ? "Completed, retaking" : STATE_LABELS[state];

export const attemptStatus = attempt => attempt.status === "waived" ? "Waived" : STATE_LABELS[stateOf([attempt])];

/** The attempt that makes the course what it is, such as the one that was passed. For a course that is only marked: undefined. */
export const decidingAttempt = ({ state, attempts }) =>
  attempts.findLast(attempt => stateOf([attempt]) === state) ?? attempts.at(-1);

/** The marked courses that new results still do not have. For the others UCAM's record counts from now on. */
export function openMarks(saved, attempts, catalog = {}, aliases = {}) {
  const current = code => findCode(code, catalog, aliases) || code;
  const found = new Set(attempts.map(({ code }) => current(code)));
  return saved.marked.filter(code => !found.has(current(code)));
}

/** A record with these marks of the saved one, and the grades the student gave them. */
export const withMarks = (record, saved, codes) => cleanAcademicRecord({ ...record, marked: codes, markedGrades: saved.markedGrades });

/** Codes whose state is new or different from the record saved before: { code: "new" | "changed" }. */
export function changedStates(before, after) {
  return Object.fromEntries(Object.entries(after).flatMap(([code, item]) => {
    const old = before[code];
    if (!old || old.marked) return [[code, "new"]];
    return stateLabel(old) === stateLabel(item) && old.attempts.length === item.attempts.length ? [] : [[code, "changed"]];
  }));
}

/** Running courses that My courses does not have, when it holds the same trimester or nothing. */
export function runningElsewhere(record, states, records) {
  const running = record.attempts.filter(({ status }) => status === "running").map(({ term }) => term).sort().at(-1);
  if (!running || (records.term && records.term !== running)) return [];
  return Object.keys(states).filter(code => states[code].attempts.some(({ status, term }) => status === "running" && term === running) &&
    !records.order.includes(code));
}
