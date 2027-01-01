import assert from "node:assert/strict";
import test from "node:test";
import { cleanPlan, mergeTaken } from "../src/shared/course-plan.js";
import { cleanRecords } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { termTotals } from "../src/shared/grading.js";
import { cleanAcademicRecord, courseStates } from "../src/shared/record.js";
import { mergeRoutine } from "../src/shared/routine-import.js";
import { classesReview, planReview, resultsByTrimester, resultsReview } from "../src/shared/save-review.js";
import { testService } from "./helpers.js";

const at = (day, start, end, room = "") => ({ day, start, end, room });
const catalog = {
  "CSE 1111": { name: "One", credits: 3, examDay: "Day 4", examSlot: "T2" }, "CSE 1112": { name: "Two", credits: 1, examDay: "In-Class" },
  "CSE 2213": { name: "Three", credits: 3, examDay: "Day 4", examSlot: "T2" }
};
const none = cleanExams(null);
const exams = cleanExams({ exams: [{ code: "CSE 1112", kind: "final", date: "2027-01-25", start: 540, end: 660, room: "402" }] });
const saved = cleanRecords({ term: "263", importedAt: 1, order: ["CSE 1111", "CSE 1112"],
  courses: { "CSE 1111": { section: "A", meetings: [at("Sat", 510, 590, "305")] }, "CSE 1112": { section: "A", meetings: [at("Tue", 510, 590, "306")] } } });
const course = (code, section, ...meetings) => ({ code, title: "", section, group: "", credits: null, meetings });
const titles = review => review.groups.map(({ title, rows }) => [title, rows.map(({ code }) => code).join()]);
const texts = review => review.notes.map(({ text }) => text).join(" ");

const review = (routine, { removeMissing = false, before = saved, kept = exams } = {}) =>
  classesReview({ result: mergeRoutine(before, routine, { source: "pdf", removeMissing }), saved: before, catalog, exams: kept, removeMissing }, "2026-12-24");

test("the first classes are one open list without a choice", () => {
  const first = review({ term: "263", courses: [course("CSE 1111", "A", at("Sat", 510, 590, "305"))] }, { before: cleanRecords(null), kept: none });
  assert.deepEqual([titles(first), first.choice, first.summary, first.notes], [[["My classes", "CSE 1111"]], null, "1 course found", []]);
  assert.deepEqual(first.groups[0].rows[0].lines, ["Sat, 8:30 AM to 9:50 AM, Room 305"]);
});

test("the classes review says what changes, and nothing leaves without the tick", () => {
  const routine = { term: "263", courses: [course("CSE 1111", "B", at("Sun", 600, 680)), course("CSE 2213", "C", at("Sun", 630, 710, "401")), course("XYZ 9999", "A")] };
  const result = review(routine);
  assert.deepEqual(titles(result), [["New", "CSE 2213,XYZ 9999"], ["Changed", "CSE 1111"], ["Not in this routine", "CSE 1112"]]);
  assert.equal(result.groups[1].rows[0].lines.at(-1), "Before: Section A; Sat, 8:30 AM to 9:50 AM, Room 305");
  for (const part of [/No class time was found for XYZ 9999/, /Class clash: CSE 1111 and CSE 2213 on Sun\./, /old room is not kept: 305/, /XYZ 9999 is not in the course catalog/]) assert.match(texts(result), part);
  assert.deepEqual([result.choice, result.groups[2].rows[0].state], [{ text: "Remove what is not in this routine: CSE 1112", on: false }, "Kept"]);
  const removing = review(routine, { removeMissing: true }).groups[2].rows[0];
  assert.equal(removing.state, "Removed");
  assert.match(removing.lines[0], /saved exam is removed too/);
});

test("another trimester replaces the classes, and exams ahead stay", () => {
  const next = review({ term: "271", courses: [course("CSE 2213", "C", at("Sun", 630, 710, "401"))] });
  assert.match(texts(next), /replaces your Fall 2026 classes with Spring 2027.*saved exams of CSE 1112 stay/);
  assert.equal(next.choice, null);
});

test("an older trimester lists every saved course with what it has", () => {
  const before = cleanRecords({ term: "271", importedAt: 1, order: ["CSE 1111", "MATH 1151"], courses: {
    "CSE 1111": { section: "A", faculty: "ABC", note: "bring a calculator", meetings: [at("Sat", 510, 590, "305")] }, "MATH 1151": {} } });
  const old = review({ term: "263", courses: [course("CSE 2213", "C", at("Sun", 630, 710))] }, { before, kept: none });
  assert.equal(old.older, true);
  assert.match(texts(old), /Fall 2026 is older than your saved Spring 2027 classes.*including any you added yourself/);
  assert.deepEqual(titles(old), [["Your saved Spring 2027 classes", "CSE 1111,MATH 1151"], ["Fall 2026 classes", "CSE 2213"]]);
  assert.deepEqual(old.groups[0].rows[0].lines, ["Sat, 8:30 AM to 9:50 AM, Room 305", "Faculty ABC", "Note: bring a calculator"]);
  assert.equal(review({ term: "272", courses: [course("CSE 2213", "C")] }, { before, kept: none }).older, false);
});

test("the classes review names the faculty, note and class times that are not kept", () => {
  const before = cleanRecords({ term: "263", importedAt: 1, order: ["CSE 1111"], courses: { "CSE 1111": {
    section: "A", faculty: "ABC", note: "bring a calculator", meetings: [at("Sat", 510, 590, "305"), at("Thu", 660, 760, "Lab 4")] } } });
  const moved = review({ term: "263", courses: [course("CSE 1111", "B", at("Sat", 510, 590))] }, { before, kept: none });
  assert.match(texts(moved), /Its faculty \(ABC\) and note \(bring a calculator\) are not kept\./);
  assert.match(texts(moved), /Importing removes this class time: Thu, 11:00 AM to 12:40 PM\./);
  const lab = review({ term: "263", courses: [course("CSE 1111", "A", at("Sat", 510, 590))] }, { before, kept: none });
  assert.equal(texts(lab).includes("faculty ("), false, "they stay with the same section");
  assert.match(texts(lab), /Importing removes this class time: Thu, 11:00 AM to 12:40 PM, Lab 4\./);
});

test("a routine without changes says so", () => {
  const same = review({ term: "263", courses: [course("CSE 1111", "A", at("Sat", 510, 590, "305")), course("CSE 1112", "A", at("Tue", 510, 590, "306"))] });
  assert.match(texts(same), /^Nothing changed/);
  assert.deepEqual(same.groups.map(({ title, closed }) => [title, closed]), [["No change", true]]);
});

test("the plan review names courses not taken in UCAM and exam clashes", () => {
  const plan = cleanPlan({ term: "271", order: ["CSE 1111", "CSE 1112"], courses: {} });
  const show = removeMissing => planReview({ result: mergeTaken(plan, { term: "271", courses: [{ code: "CSE 1111" }, { code: "CSE 2213" }] }, { removeMissing }), saved: plan, catalog, removeMissing });
  const kept = show(false);
  assert.deepEqual(titles(kept), [["Added", "CSE 2213"], ["Kept from your plan", "CSE 1112"], ["Unchanged", "CSE 1111"]]);
  assert.match(kept.summary, /^Spring 2027, 3 courses, 7 credits/);
  assert.match(texts(kept), /CSE 1111 and CSE 2213 have the same exam slot: Day 4, Slot T2/);
  assert.deepEqual(titles(show(true))[1], ["Removed", "CSE 1112"]);
  assert.match(show(true).summary, /^Spring 2027, 2 courses, 6 credits/);
});

test("the results review warns before results are lost", () => {
  const states = (...attempts) => courseStates(cleanAcademicRecord({ attempts: attempts.map(([term, code, grade]) => ({ term, code, title: "", credits: 3, grade, status: "" })) }), catalog);
  const before = states(["251", "CSE 1111", "F"], ["251", "CSE 1112", "A"]);
  const first = resultsReview({ states: before, saved: {}, catalog });
  assert.deepEqual(titles(first), [["Failed", "CSE 1111"], ["Completed", "CSE 1112"]]);
  const next = resultsReview({ states: states(["251", "CSE 1111", "F"], ["252", "CSE 1111", "B"]), saved: before, catalog, profile: { text: "Set", on: true } });
  assert.deepEqual(titles(next), [["New or changed", "CSE 1111"], ["Not in these results", "CSE 1112"]]);
  assert.match(texts(next), /CSE 1112 is not in these results\. Importing removes it/);
  assert.deepEqual(next.choice, { text: "Set", on: true });
  const attempts = cleanAcademicRecord({ attempts: [
    { term: "262", code: "CSE 1111", credits: 3, grade: "F", point: 0 },
    { term: "263", code: "CSE 1111", credits: 3, grade: "B", point: 3 }
  ] }).attempts;
  assert.deepEqual(resultsByTrimester(attempts, catalog).map(({ title, rows }) =>
    [title.slice(0, 3), rows[0].grade, rows[0].point, rows[0].state]), [["263", "B", 3, "Completed"], ["262", "F", 0, "Failed"]]);
  const corrected = resultsReview({ states: states(["251", "CSE 1111", "F"], ["251", "CSE 1112", "B"]), saved: before, catalog });
  assert.deepEqual(titles(corrected)[0], ["New or changed", "CSE 1112"]);
  assert.equal(texts(resultsReview({ states: before, saved: before, catalog })), "These results match your current records.");
});

test("below each trimester stand its GPA and the CGPA after it, from UCAM where it has them", () => {
  const attempt = (term, code, grade, point) => ({ term, code, title: "", credits: 3, grade, point, status: "" });
  const attempts = [attempt("251", "CSE 1111", "F", 0), attempt("251", "CSE 2213", "A", 4), attempt("252", "CSE 1111", "B", 3), { term: "263", code: "CSE 1112", credits: 1, status: "running" }];
  const groups = own => {
    const record = cleanAcademicRecord({ attempts, ...own });
    return resultsByTrimester(record.attempts, catalog, termTotals(courseStates(record, catalog), record)).map(({ closed, totals }) => [closed, ...totals.map(({ label, value }) => `${label} ${value}`)]);
  };
  assert.deepEqual(groups({}), [[false], [true, "Estimated trimester GPA 3.00", "Estimated CGPA 3.50"], [true, "Estimated trimester GPA 2.00", "Estimated CGPA 2.00"]], "a repeated course counts once, with its newest grade");
  assert.deepEqual(groups({ cgpa: 3.48, terms: { "251": { credits: 6, gpa: 1.9, cgpa: 1.91 } } }),
    [[false], [true, "Estimated trimester GPA 3.00", "CGPA 3.48"], [true, "Trimester GPA 1.90", "CGPA 1.91"]]);
});

test("a row of the results shows the grade that counts, and other attempts below", () => {
  const attempt = (term, code, grade, status = "", point = null) => ({ term, code, title: "", credits: 3, grade, status, point });
  const states = courseStates(cleanAcademicRecord({ attempts: [attempt("251", "CSE 1111", "F", "", 0), attempt("252", "CSE 1111", "B", "", 3),
    attempt("251", "CSE 1112", "F", "", 0), attempt("263", "CSE 1112", "", "running"), attempt("251", "CSE 2213", "W", "withdrawn", 0)] }), catalog);
  const { groups } = resultsReview({ states, saved: {}, catalog, byStatus: true });
  assert.deepEqual(groups.map(({ title, rows: [{ detail, grade, point, state, lines }] }) => [title, detail, grade, point, state, lines]), [
    ["Running", "Fall 2026", "", null, "", ["Also Spring 2025: F"]],
    ["Withdrawn", "Spring 2025", "W", null, "", []],
    ["Completed", "Summer 2025", "B", 3, "", ["Also Spring 2025: F"]]]);
});

test("a course that leaves with a routine takes its saved exam along, and Undo brings both back", async () => {
  const routine = { term: "263", courses: [course("CSE 1111", "A", at("Sat", 510, 590, "305"))] };
  const { send, state } = testService({ courseRecords: saved, examRecords: exams });
  await send({ type: "IMPORT_ROUTINE", routine, source: "pdf", removeMissing: false });
  assert.deepEqual([state.courseRecords.order.length, state.examRecords.exams.length], [2, 1]);
  const { undo } = await send({ type: "IMPORT_ROUTINE", routine, source: "pdf", removeMissing: true });
  assert.deepEqual([state.courseRecords.order, state.examRecords.exams], [["CSE 1111"], []]);
  await send({ type: "UNDO_SAVE", id: undo });
  assert.deepEqual([state.courseRecords.order.length, state.examRecords.exams[0].code], [2, "CSE 1112"]);
});

test("a new trimester keeps the saved exams", async () => {
  const { send, state } = testService({ courseRecords: saved, examRecords: exams });
  await send({ type: "IMPORT_ROUTINE", routine: { term: "271", courses: [course("CSE 2213", "C")] }, source: "pdf", removeMissing: true });
  assert.deepEqual([state.courseRecords.term, state.examRecords.exams.length], ["271", 1]);
});
