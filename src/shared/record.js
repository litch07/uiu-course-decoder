// The results from UCAM's Result History page and the courses a student marked as done. Pure functions.
//
// record:  { loadedAt, source, program, batch, degreeCredits, attempts, marked: [code] }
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
  return {
    loadedAt: attempts.length ? positive(value.loadedAt) ?? 0 : 0,
    source: attempts.length && RECORD_SOURCES.includes(value.source) ? value.source : "",
    program: text(value?.program, 60), batch: isTerm(value?.batch) ? value.batch : "", degreeCredits: positive(value?.degreeCredits),
    ...(isCgpa(value?.cgpa) && { cgpa: value.cgpa }), attempts, marked: cleanCodes(value?.marked)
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
export function readAttempts(rows, { waived = false } = {}) {
  const header = rows.findIndex(cells => resultColumns(cells));
  const columns = header < 0 ? DEFAULT_COLUMNS : resultColumns(rows[header]);
  return rows.slice(header + 1).flatMap(cells => {
    const cell = name => columns[name] >= 0 ? (cells[columns[name]] ?? "").trim() : "";
    if (!isCourseCode(cell("code")) || (header < 0 && !isTerm(cell("term")))) return [];
    const status = waived ? "waived" : readStatus(cell("status"));
    const term = cell("term").match(/^\d{3}\b/)?.[0] ?? "";
    // An unknown status without a grade is kept as written, so the student sees it.
    return [cleanAttempt({ term, code: cell("code"), title: cell("title"), credits: parseFloat(cell("credits")),
      point: cell("point") ? Number(cell("point")) : undefined, grade: cell("grade").toUpperCase() || (status ? "" : cell("status")), status })];
  });
}

const PLAIN_ROW = /^(\d{3})\s+([A-Z]{2,5}\s*\d{3,4}[A-Z]?)\s+(.+?)\s+(\d+(?:\.\d+)?)(?:\s+([A-FIW][+-]?))?(?:\s+(\d(?:\.\d+)?))?(?:\s+(Dp|Withdraw\w*|Running Course))?$/i;

/** The copied Result History table, or null when the text holds no results. */
export function parseResults(value) {
  const rows = String(value).split(/\r?\n/).map(line => line.includes("\t") ? line.split("\t").map(cell => cell.trim())
    : (line.trim().match(PLAIN_ROW) ?? []).slice(1).map(cell => cell ?? "")).filter(cells => cells.length > 1);
  const attempts = readAttempts(rows).slice(0, MAX_ATTEMPTS);
  return attempts.length ? { program: "", batch: "", degreeCredits: null, attempts } : null;
}

/** Results read from UCAM or pasted, with only usable values, or null. */
export function cleanResults(value) {
  const { program, batch, degreeCredits, cgpa, attempts } = cleanAcademicRecord(value);
  return attempts.length ? { program, batch, degreeCredits, ...(cgpa != null && { cgpa }), attempts } : null;
}

/** The most recent cumulative GPA actually reported in UCAM's trimester summary. */
export function readCgpa(rows) {
  const header = rows.findIndex(row => row.some(cell => /^cgpa$/i.test(cell)));
  if (header < 0) return undefined;
  const column = rows[header].findIndex(cell => /^cgpa$/i.test(cell));
  const termColumn = rows[header].findIndex(cell => /^(trimester|semester|term)$/i.test(cell));
  if (termColumn < 0) return undefined;
  return rows.slice(header + 1).flatMap(row => {
    const term = parseTerm(row[termColumn]) || row[termColumn]?.match(/^\d{2}[123]\b/)?.[0];
    const text = row[column]?.trim();
    const cgpa = /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
    return term && isCgpa(cgpa) ? [{ term, cgpa }] : [];
  }).sort((a, b) => a.term.localeCompare(b.term)).at(-1)?.cgpa;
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
 * marked: the student said so, because the results do not have the course.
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
    states[code] ??= { state: "done", marked: true, attempts: [], retaking: false, title: "", credits: catalog[code]?.credits ?? null };
  }
  return states;
}

/** Credits of the courses that are done, each counted once. */
export const completedCredits = states => sumCredits(Object.values(states).filter(({ state }) => state === "done").map(({ credits }) => credits ?? 0));

/** "Fall 2024: F, Spring 2025: B+" */
export const attemptText = ({ term, grade, status }) => [termName(term),
  { running: "running", dropped: "dropped", withdrawn: "withdrawn", waived: "waived" }[status] ?? (grade || "no grade yet")].filter(Boolean).join(": ");

export const STATE_LABELS = { done: "Completed", running: "Running", failed: "Failed", withdrawn: "Withdrawn", dropped: "Dropped", other: "Other" };
export const stateLabel = ({ state, retaking }) => retaking ? "Completed, retaking" : STATE_LABELS[state];

export const attemptStatus = attempt => attempt.status === "waived" ? "Waived" : STATE_LABELS[stateOf([attempt])];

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
