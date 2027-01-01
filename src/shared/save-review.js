// What the review page shows before classes, a plan or results are saved. Pure functions.
//
// Each review: { summary, notes: [{ text, warning }], groups: [{ title, closed, rows, totals? }], choice }
// row: { code, detail, name, lines: [text], state, grade, point }  grade and point: only of results; closed: the group starts closed, so it only shows how many there are
// totals: [{ label, value }]  the GPA and CGPA below a trimester
// choice: a tick box { text, on }, or null
// older: the classes review would replace a newer trimester, so keeping what is saved is the main action
import { normalizeCourse } from "./catalog.js";
import { classTimes, creditsText, facultyText, resultRows, sectionText } from "./course-page.js";
import { recordRooms } from "./course-records.js";
import { examLabel as savedExamLabel, examOf, examProgress, examsTitle } from "./exam-records.js";
import { creditSummary, examClashes, examLabel } from "./plan.js";
import { attemptStatus, changedStates, completedCredits, decidingAttempt, studentWords } from "./record.js";
import { termName } from "./term.js";
import { dateStamp, shortDate } from "./time.js";
import { classClashes, clashText } from "./timetable.js";
import { joined, plural, unreadRows } from "./words.js";

const warning = text => ({ text, warning: true });
const isAre = codes => codes.length === 1 ? "is" : "are";
/** The codes, or only how many when the list below names them better. */
const named = codes => codes.length > 3 ? plural(codes.length, "course") : joined(codes);
const shown = groups => groups.filter(({ rows }) => rows.length);
const timeLines = record => classTimes(record).map(({ when, room }) => [when, room].filter(Boolean).join(", "));

/** UCAM gives withdrawn and dropped courses 0.00, which says nothing. */
const pointOf = ({ grade, status, point }) => grade && !["withdrawn", "dropped"].includes(status) ? point ?? null : null;

/** What the saved record had in place of what changed: "Before: Section A, Sat and Tue, 8:30 AM to 9:50 AM". */
function before(saved, record, changes) {
  const lines = timeLines(saved);
  const moved = lines.join() !== timeLines(record).join();
  const parts = [changes.some(change => /^(?:Section|group)/.test(change)) && sectionText(saved), ...(moved ? lines : []),
    changes.includes("credits") && creditsText(saved.credits)].filter(Boolean);
  return parts.length ? "Before: " + parts.join("; ") : "";
}

/**
 * The saved class times that the new record has no class for, such as a lab the student added by hand: "" when none leave.
 * rooms: also name their rooms
 */
function removedTimes(saved, record, rooms = true) {
  const fits = (old, next) => (!old.day || old.day === next.day) && (old.start === null || old.start === next.start);
  const meetings = saved.meetings.filter(old => (old.day || old.start !== null) && !record.meetings.some(next => fits(old, next)));
  return classTimes({ meetings }).map(({ when, room }) => [when, rooms && room].filter(Boolean).join(", ")).join("; ");
}

/** What a changed course does not keep, in one warning, or null. */
function lostDetails({ code, record, lostRooms }, saved) {
  const details = [saved.faculty && !record.faculty && `faculty (${saved.faculty})`, saved.note && !record.note && `note (${saved.note})`].filter(Boolean);
  const gone = removedTimes(saved, record, !lostRooms.length);
  if (!lostRooms.length && !details.length && !gone) return null;
  return warning([
    lostRooms.length ? `${code} changed, so its old room is not kept: ${lostRooms.join(", ")}. Add the new one after saving.` : `${code} changed.`,
    details.length && `Its ${joined(details)} ${details.length === 1 ? "is" : "are"} not kept.`,
    gone && `Importing removes this class time: ${gone}.`
  ].filter(Boolean).join(" "));
}

/** The courses without a class time that should have one. Projects have none. courses: from mergeRoutine */
const noClassTime = courses =>
  courses.filter(({ record }) => !record.meetings.length && !record.group && record.section !== "X").map(({ code }) => code);

/**
 * result: from mergeRoutine; saved: My courses before; termKnown: the routine named its trimester
 * missed: how many rows of UCAM's table, the PDF or the pasted text were not understood
 * removeMissing: the student ticked the box. Nothing leaves My courses without it, except when another trimester takes its place.
 */
export function classesReview({ result, saved, catalog, exams, termKnown = true, missed = 0, removeMissing = false }, today = dateStamp()) {
  const { records, courses, missing, replaces } = result;
  const fresh = !!replaces || !saved.order.length;
  // An older trimester is more likely a mistake than a new one, so everything it would remove is listed.
  const older = replaces > records.term;
  const row = ({ code, record, changes, status }) => ({
    code, detail: sectionText(record), name: normalizeCourse(catalog[code]).name || record.title, state: "",
    lines: [...timeLines(record), status === "changed" && before(saved.courses[code], record, changes)].filter(Boolean)
  });
  const leaving = code => {
    const exam = examOf(exams, code);
    return { code, detail: sectionText(saved.courses[code]), name: normalizeCourse(catalog[code]).name || saved.courses[code].title, state: removeMissing ? "Removed" : "Kept",
      lines: [removeMissing && exam && `Its saved exam is removed too: ${savedExamLabel(exam)}`].filter(Boolean) };
  };
  const by = status => courses.filter(course => course.status === status).map(row);
  const lost = code => {
    const record = saved.courses[code];
    return { code, detail: sectionText(record), name: normalizeCourse(catalog[code]).name || record.title, state: "",
      lines: [...timeLines(record), facultyText(record), record.note && "Note: " + record.note].filter(Boolean) };
  };
  const unknown = courses.filter(({ code }) => !catalog[code]).map(({ code }) => code);
  const noTime = noClassTime(courses);
  const clashes = classClashes(records.courses);
  const ahead = replaces ? missing.filter(code => examOf(exams, code)?.date >= today) : [];
  return {
    summary: `${plural(courses.length, "course")} found`,
    notes: [
      replaces && warning(older
        ? `${termName(records.term)} is older than your saved ${termName(replaces)} classes. Replacing them removes every saved course, including any you added yourself.`
        : `This replaces your ${termName(replaces)} classes with ${termName(records.term)}.`),
      ahead.length && { text: `Your saved exams of ${joined(ahead)} stay in My exams.` },
      !termKnown && warning("The trimester was not found. Check the one that is selected."),
      missed && warning(unreadRows(missed, "the class routine")),
      noTime.length && warning(`No class time was found for ${joined(noTime)}.`),
      clashes.length && warning(clashes.map(clashText).join(" ")),
      ...courses.filter(({ status }) => status === "changed").map(course => lostDetails(course, saved.courses[course.code])),
      unknown.length && warning(`${joined(unknown)} ${isAre(unknown)} not in the course catalog, so exams and prerequisites are not known.`),
      !fresh && courses.every(({ status }) => status === "same") && !missing.length && { text: "Nothing changed" + (saved.importedAt ? ` since ${shortDate(dateStamp(new Date(saved.importedAt)))}` : "") + "." },
      courses.some(({ record }) => record.meetings.length && !recordRooms(record).length) &&
        { text: "Some classes have no room yet. UCAM's class routine does not show rooms, but your registration PDF does." }
    ].filter(Boolean),
    older,
    groups: shown(fresh ? [...(older ? [{ title: `Your saved ${termName(replaces)} classes`, closed: false, rows: saved.order.map(lost) }] : []),
      { title: older ? `${termName(records.term)} classes` : "My classes", closed: false, rows: courses.map(row) }] : [
      { title: "New", closed: false, rows: by("new") }, { title: "Changed", closed: false, rows: by("changed") },
      { title: "Not in this routine", closed: false, rows: missing.map(leaving) }, { title: "No change", closed: true, rows: by("same") }]),
    choice: missing.length && !replaces ? { text: `Remove what is not in this routine: ${named(missing)}`, on: removeMissing } : null
  };
}

/** result: from mergeTaken; saved: the plan before */
export function planReview({ result, saved, catalog, missed = 0, removeMissing = false }) {
  const { plan, courses, missing, replaces } = result;
  const row = (code, { title, credits }, state = "") => {
    const course = normalizeCourse(catalog[code]);
    return { code, detail: creditsText(course.credits ?? credits), name: course.name || title, state,
      lines: [examLabel(course.examDay === "In-Class" ? "" : course.examDay, course.examSlot)].filter(Boolean).map(text => "Tentative exam: " + text) };
  };
  const by = status => courses.filter(course => course.status === status).map(course => row(course.code, course));
  const unknown = plan.order.filter(code => !catalog[code]);
  const removed = replaces ? saved.order : removeMissing ? missing : [];
  return {
    summary: [termName(plan.term), plural(plan.order.length, "course"), creditSummary(plan.order, catalog, plan.courses).label].join(", "),
    notes: [
      replaces && warning(`This replaces your ${termName(replaces)} plan with ${termName(plan.term)}.`),
      missed && warning(unreadRows(missed, "Taken Courses")),
      ...examClashes(plan.order, catalog).map(({ day, slot, courses: codes }) => warning(`${joined(codes)} have the same exam slot: ${examLabel(day, slot)}.`)),
      unknown.length && warning(`${joined(unknown)} ${isAre(unknown)} not in the course catalog. The title and credits from UCAM are kept.`),
      !by("new").length && !missing.length && !missed && { text: "Nothing changed. Your plan has these courses already." }
    ].filter(Boolean),
    groups: shown([
      { title: "Added", closed: false, rows: by("new") },
      { title: "Removed", closed: false, rows: removed.map(code => row(code, saved.courses[code], "Removed")) },
      { title: "Kept from your plan", closed: false, rows: removeMissing || replaces ? [] : missing.map(code => row(code, saved.courses[code], "Kept")) },
      { title: "Unchanged", closed: true, rows: by("same") }]),
    choice: missing.length ? { text: `Remove what is not taken in UCAM: ${named(missing)}`, on: removeMissing } : null
  };
}

const ORDER = ["running", "failed", "withdrawn", "dropped", "other", "done"];
const TITLES = { running: "Running", failed: "Failed", withdrawn: "Withdrawn", dropped: "Dropped", other: "Other grades", done: "Completed" };

/**
 * states and saved: from courseStates, of the new results and of what is kept now
 * completed: the credits UCAM counts, else they are added up
 * profile: { text, on } when UCAM names another program or batch than the saved one
 */
export function resultsReview({ states, saved, catalog, completed = completedCredits(states), profile = null, missed = 0, byStatus = false }) {
  // The group says how it went, so the row says when and with which grade. Other attempts stand below.
  const row = (code, state = "") => {
    const own = states[code] ?? saved[code];
    const main = decidingAttempt(own);
    const others = resultRows({ attempts: own.attempts.filter(attempt => attempt !== main) }).map(({ term, result }) => `${term}: ${result}`);
    return { code, detail: main ? termName(main.term) || "Trimester not listed" : "", name: normalizeCourse(catalog[code]).name || own.title, credits: main?.credits ?? undefined, state,
      grade: main?.grade ?? "", point: main ? pointOf(main) : null, lines: others.length ? ["Also " + others.join(", ")] : [] };
  };
  const codes = Object.keys(states);
  const repeat = Object.values(saved).some(({ attempts }) => attempts.length);
  const changes = changedStates(saved, states);
  // A copy of only some rows would drop the rest of the results.
  const gone = Object.keys(saved).filter(code => saved[code].attempts.length && !states[code]);
  const gradeHistory = attempts => attempts.map(({ term, grade, status, credits, point }) =>
    JSON.stringify([term, grade, status, credits, point])).sort().join("\n");
  const changed = codes.filter(code => changes[code] || gradeHistory(states[code].attempts) !== gradeHistory(saved[code].attempts));
  const changedCodes = new Set(changed);
  return {
    summary: `${plural(codes.length, "course")}, ${completed} credits completed`,
    notes: [
      missed && warning(unreadRows(missed, "your results")),
      gone.length && warning(`${named(gone)} ${isAre(gone)} not in these results. Importing removes ${gone.length === 1 ? "it" : "them"} from your results.`),
      repeat && !changed.length && !gone.length && { text: "These results match your current records." }
    ].filter(Boolean),
    groups: shown(repeat && !byStatus ? [
      { title: "New or changed", closed: false, rows: changed.map(code => row(code)) },
      { title: "Not in these results", closed: false, rows: gone.map(code => row(code, "Removed")) },
      { title: "No change", closed: true, rows: codes.filter(code => !changedCodes.has(code)).map(code => row(code)) }
    ] : [
      ...ORDER.map(name => ({ title: TITLES[name], closed: false, rows: codes.filter(code => states[code].state === name).map(code => row(code)) })),
      { title: "Not in these results", closed: false, rows: gone.map(code => row(code, "Removed")) }
    ]),
    choice: profile
  };
}

/**
 * result: from mergeExams; found: { records, skipped } from the exam site; saved: the exams kept now
 * removeMissing: the student ticked the box. Without it, exams still to come stay.
 */
export function examsReview({ result, found: { records, skipped = 0 }, saved, catalog, removeMissing = false }, now = new Date()) {
  const { exams, missing, replaced } = result;
  const row = (exam, more = [], state = "") => ({ code: exam.code, detail: sectionText({ section: exam.section, group: "" }), name: normalizeCourse(catalog[exam.code]).name || exam.title, state,
    lines: [savedExamLabel({ ...exam, kind: "" }), ...more] });
  const by = status => exams.filter(item => item.status === status).map(({ exam, before }) => row(exam, status === "changed" ? [`Before: ${savedExamLabel({ ...before, kind: "" })}`] : []));
  const fresh = !exams.some(({ before }) => before) && !missing.length;
  const { over, text } = examProgress(records, now);
  return {
    summary: `${plural(exams.length, examsTitle(records).toLowerCase().replace(/s$/, ""))} found`,
    notes: [
      replaced.length && warning(`This replaces your saved ${examsTitle(saved).toLowerCase()}, which are still to come.`),
      skipped && warning(`${plural(skipped, "exam")} without a date ${skipped === 1 ? "is" : "are"} left out.`),
      over && text && { text: `${examsTitle(records)}: ${text.replace(/^./, letter => letter.toLowerCase())}.` },
      !missing.length && !fresh && !skipped && exams.every(({ status }) => status === "same") && { text: "Nothing changed." }
    ].filter(Boolean),
    groups: shown(fresh ? [{ title: examsTitle(records), closed: false, rows: by("new") },
      { title: "Replaced", closed: false, rows: replaced.map(exam => row(exam, [], "Removed")) }] : [
      { title: "New", closed: false, rows: by("new") }, { title: "Changed", closed: false, rows: by("changed") },
      { title: "Not in this list", closed: false, rows: missing.map(exam => row(exam, [], removeMissing ? "Removed" : "Kept")) },
      { title: "No change", closed: true, rows: by("same") }]),
    choice: missing.length ? { text: `Remove what is not in this list: ${named(missing.map(({ code }) => code))}`, on: removeMissing } : null
  };
}

/** What the review says about the name and ID that stand on UCAM's page: { text, label }, or null without them. */
export const studentChoice = student => student ? {
  text: `UCAM also shows your ${studentWords(student)}: ${[student.name, student.id].filter(Boolean).join(", ")}. Saved on this device too, and only in an export when you tick it there.`,
  label: `Save my ${studentWords(student)} too`
} : null;

/** The choice about marked courses that new results do not have: its question and two answers, or null without any. marks: from openMarks */
export const marksChoice = (marks, grades = {}) => marks.length ? {
  text: `You marked ${joined(marks.map(code => code + (grades[code] ? ` (${grades[code]})` : "")))} as completed, but UCAM does not have ${marks.length === 1 ? "it" : "them"} yet.`,
  keep: "Keep my manual marks", replace: "Replace with UCAM only"
} : null;

/**
 * Which marks of the student end with these results, because UCAM has the course now with another grade or without a pass, or "".
 * marked and grades: of the saved record; kept: from openMarks; states: of the new results
 */
export function marksEnded({ marked, markedGrades: grades = {} }, kept, states) {
  const ended = marked.filter(code => !kept.includes(code) && (states[code]?.state !== "done" || (grades[code] && decidingAttempt(states[code]).grade !== grades[code])));
  return ended.length ? `UCAM has results for ${joined(ended.map(code => code + (grades[code] ? ` (you gave it ${grades[code]})` : "")))} now. Importing replaces your ${ended.length === 1 ? "mark" : "marks"} with them.` : "";
}

/** Keep every attempt, including repeated courses and grades from older trimesters. totals: from termTotals */
export function resultsByTrimester(attempts, catalog, totals = new Map()) {
  const groups = new Map();
  for (const attempt of attempts) {
    const { term, code, title, credits, grade } = attempt;
    if (!groups.has(term)) groups.set(term, []);
    groups.get(term).push({ code, name: title || normalizeCourse(catalog[code]).name,
      credits, grade, point: pointOf(attempt), state: attemptStatus(attempt) });
  }
  return [...groups].sort(([first], [second]) => second.localeCompare(first)).map(([term, rows], index) =>
    ({ term, title: term ? `${term} · ${termName(term)}` : "Trimester not listed", closed: index > 0, rows, totals: totals.get(term) ?? [] }));
}
