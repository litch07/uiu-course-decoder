// What every import says before it saves: rows that were not read, the name and ID, changed exams, and what a restore takes away.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { compareBackup, hasPersonal, makeBackup, readBackup } from "../src/shared/backup.js";
import { cleanExams, mergeExams } from "../src/shared/exam-records.js";
import { parseResults, readResultRows } from "../src/shared/record.js";
import { parseRegistration } from "../src/shared/registration-pdf.js";
import { parseRoutine } from "../src/shared/routine-import.js";
import { examsReview, planReview, resultsReview, studentChoice } from "../src/shared/save-review.js";
import { cleanCapture, readTaken } from "../src/shared/ucam-page.js";
import { LOCAL_ONLY } from "../src/shared/words.js";
import { fakePage, testService } from "./helpers.js";

const NOW = new Date(2026, 11, 4, 9).getTime();
const student = { name: "Test Student", id: "0119990042" };
const notes = ({ notes: list }) => list.map(({ text }) => text);

/* ---------- Rows that were not read ---------- */

test("a pasted routine counts the rows it could not read, and gives no course the time of another", () => {
  const read = text => { const { courses, missed } = parseRoutine(text); return [courses.map(({ code, meetings }) => [code, meetings.length]), missed]; };
  assert.deepEqual(read("Saturday\nCSE 1111 (A)\t08:30 AM-09:50 AM\nTuesday\nCSE 1111 (A)\t8.30 AM to 9.50 AM"), [[["CSE 1111", 1]], 1]);
  assert.deepEqual(read("Saturday\nCSE 1111 (A)\t08:30 AM-09:50 AM\nPHY 2105 B\t10:00 AM-11:20 AM"), [[["CSE 1111", 1]], 1]);
  assert.deepEqual(read("Saturday\nCSE 1111 (A)\n08:30 AM-09:50 AM\nCSE 1111 (A)\n08:30 AM-09:50 AM"), [[["CSE 1111", 1]], 0], "line breaks and repeats are no problem");
});

test("a PDF row without a readable time is counted, and its room stays out of the class before", () => {
  const at = (...cells) => cells.map((text, index) => text && { text, x: index * 100, width: 40 }).filter(Boolean);
  const head = at("Code", "Title", "Section", "Day", "Time", "Room");
  const rows = more => parseRegistration([head, at("CSE 1111", "Programming", "A", "Sat", "08:30 AM - 09:50 AM", "301"), ...more]);
  const lost = rows([at("", "", "", "Tue", "half past eight", "302"), at("", "", "", "", "", "Annex")]);
  assert.deepEqual([lost.courses[0].meetings.map(({ day, room }) => [day, room]), lost.missed], [[["Sat", "301"]], 1]);
  const wrapped = rows([at("", "", "", "", "", "(Lab)")]);
  assert.deepEqual([wrapped.courses[0].meetings[0].room, wrapped.missed], ["301 (Lab)", 0]);
});

test("pasted and captured results count rows that could not be read", () => {
  const paste = parseResults("Trimester\tCourse ID\tCourse Name\tCredit\tGrade\n251\tCSE 1111\tProgramming\t3.00\tB+\n251\tCSE-X\tPhysics\t3.00\tA\n\nTotal\t\t\t3.00");
  assert.deepEqual([paste.attempts.length, paste.missed], [1, 1]);
  assert.equal(parseResults("251 CSE 1111 Programming 3.00 B+\n251 PHY 2105 Physics three A").missed, 1);
  assert.equal("missed" in parseResults("251\tCSE 1111\tProgramming\t3.00\tB+\n251\t9.00\t3.33"), false, "a row of the summary is no result");
  assert.equal(readResultRows([["Trimester", "Course ID", "Grade"], ["No results found"]]).missed, 0);
  const review = resultsReview({ states: {}, saved: {}, catalog: {}, missed: 2 });
  assert.deepEqual(notes(review), ["2 rows of your results could not be read. Compare this list with UCAM."]);
});

test("the plan counts rows of Taken Courses, and its strip sends them to the review", async () => {
  const table = rows => `<table id="ctl00_MainContainer_gvTakenCourse"><tr><th>Code</th><th>Title</th><th>Credit</th><th>Grade</th></tr>${rows.map(cells => `<tr>${cells.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</table>`;
  const { doc } = fakePage(table([["CSE 1111", "Programming", "3", ""], ["CSE-?", "Physics", "3", ""], ["", "Total", "6", ""]]), "https://ucam.uiu.ac.bd/Student/PreAdvising.aspx");
  const taken = readTaken(doc);
  assert.deepEqual([taken.courses.length, taken.missed], [1, 1]);
  assert.equal(cleanCapture(taken).missed, 1);
  const { send, state } = testService({}, { now: () => NOW });
  const { strip } = await send({ type: "SAVE_PAGE", capture: taken });
  assert.deepEqual([strip.text, strip.buttons.map(({ label }) => label), state.draftCourses], ["1 row could not be read. Please check before saving.", ["Review"], undefined]);
  const result = { plan: { term: "271", order: [], courses: {} }, courses: [], missing: [], replaces: "" };
  assert.deepEqual(notes(planReview({ result, saved: { order: [], courses: {} }, catalog: {}, missed: 1 })), ["1 row of Taken Courses could not be read. Compare this list with UCAM."]);
});

/* ---------- Name and student ID ---------- */

const passed = (code, grade = "A") => ({ term: "243", code, title: "", credits: 3, grade, status: "" });
const page = codes => ({ kind: "results", program: "BSCSE", batch: "243", attempts: codes.map(code => passed(code)), student });

test("UCAM's strip says that the name and ID are saved, and can leave them out for good", async () => {
  const { send, state } = testService({}, { now: () => NOW });
  const save = (codes, answer) => send({ type: "SAVE_PAGE", capture: page(codes), answer });
  const first = await save(["CSE 1111"]);
  assert.match(first.strip.text, /Your name and student ID are saved on this device too\.$/);
  assert.ok(!JSON.stringify(first.strip).includes(student.name) && !JSON.stringify(first.strip).includes(student.id));
  assert.deepEqual(first.strip.buttons.map(({ label }) => label), ["Leave them out", "Undo", "View results"]);
  assert.deepEqual(state.studentDetails, student);
  const without = await save(["CSE 1111"], { choice: first.strip.buttons[0].act.answer });
  assert.deepEqual([state.studentDetails, state.academicRecord.attempts.length], [false, 1]);
  await save(["CSE 1111", "CSE 1112"]);
  assert.equal(state.studentDetails, false, "the next update does not bring them back");
  assert.equal(without.undo, first.undo);
});

test("Undo after leaving them out still brings back what was there before the import", async () => {
  const { send, state } = testService({}, { now: () => NOW });
  await send({ type: "SAVE_PAGE", capture: page(["CSE 1111"]) });
  const { undo } = await send({ type: "SAVE_PAGE", capture: page(["CSE 1111"]), answer: { choice: "no-student" } });
  assert.equal((await send({ type: "UNDO_SAVE", id: undo })).ok, true);
  assert.deepEqual([state.academicRecord, state.studentDetails], [undefined, undefined]);
});

test("the review names both and saves them only when ticked", async () => {
  assert.match(studentChoice(student).text, /your name and student ID: Test Student, 0119990042\. Saved on this device too/);
  assert.equal(studentChoice({ name: "", id: "0119990042" }).label, "Save my student ID too");
  assert.equal(studentChoice(null), null);
  const { send, state } = testService({}, { now: () => NOW });
  const save = who => send({ type: "SAVE_RESULTS", source: "ucam", results: { attempts: [passed("CSE 1111")] }, student: who });
  await save(student);
  assert.deepEqual(state.studentDetails, student);
  await save(undefined);
  assert.deepEqual(state.studentDetails, student, "a page without them changes nothing");
  await save(false);
  assert.equal(state.studentDetails, false);
});

/* ---------- Exams ---------- */

const exam = (code, own = {}) => ({ code, aliases: [], section: "A", title: "", date: "2026-12-09", start: 870, end: 990, room: "309", rooms: [], ...own });
const midterm = exams => cleanExams({ term: "263", kind: "midterm", exams });

test("changed dates, times and rooms are named before they are saved", async () => {
  const saved = midterm([exam("CSE 1111"), exam("PHY 1101", { date: "2026-12-10" })]);
  const next = midterm([exam("CSE 1111", { room: "403" }), exam("PHY 1101", { date: "2026-12-12" })]);
  const { send, state } = testService({ examRecords: saved }, { now: () => NOW });
  const save = answer => send({ type: "SAVE_PAGE", capture: { kind: "exams", records: next, skipped: 0 }, answer });
  const { strip } = await save();
  assert.match(strip.text, /^CSE 1111: exam room 309 becomes exam room 403\. PHY 1101: Thu, 10 Dec, .+ becomes Sat, 12 Dec, .+\.$/);
  assert.deepEqual([strip.title, strip.buttons.map(({ label }) => label), state.examRecords.exams[0].room], ["2 changes:", ["Not now", "Save changes"], "309"]);
  assert.equal((await save({ choice: "save", asks: strip.text })).saved, true);
  assert.equal(state.examRecords.exams[0].room, "403");
});

test("more changes than fit in a strip go to the review page", async () => {
  const codes = ["CSE 1111", "CSE 1112", "PHY 1101", "ENG 1011"];
  const { send, state } = testService({ examRecords: midterm(codes.map(code => exam(code))) }, { now: () => NOW });
  const capture = { kind: "exams", records: midterm(codes.map(code => exam(code, { date: "2026-12-11" }))), skipped: 1 };
  const { strip } = await send({ type: "SAVE_PAGE", capture });
  assert.deepEqual([strip.title, strip.buttons[0].act], ["4 changes.", { review: true }]);
  assert.equal((await send({ type: "SAVE_CAPTURE", capture })).ok, true);
  assert.deepEqual([state.pendingImport.kind, state.pendingImport.skipped], ["exams", 1]);
});

test("the review of exams shows before and after, and what is not in the list", async () => {
  const saved = midterm([exam("CSE 1111"), exam("CSE 1112"), exam("PHY 1101")]);
  const records = midterm([exam("CSE 1111", { room: "403" }), exam("CSE 1112"), exam("ENG 1011")]);
  const now = new Date(NOW);
  const review = removeMissing => examsReview({ result: mergeExams(saved, records, { removeMissing, now }), found: { records, skipped: 1 }, saved, catalog: {}, removeMissing }, now);
  const { summary, groups, choice, notes: said } = review(false);
  assert.equal(summary, "3 midterm exams found");
  assert.deepEqual(groups.map(({ title, rows }) => [title, rows.map(({ code, state }) => code + state)]),
    [["New", ["ENG 1011"]], ["Changed", ["CSE 1111"]], ["Not in this list", ["PHY 1101Kept"]], ["No change", ["CSE 1112"]]]);
  assert.match(groups[1].rows[0].lines.join(), /Exam room 403.*Before: .*Exam room 309/);
  assert.deepEqual([choice.on, said.map(({ text }) => text)], [false, ["1 exam without a date is left out."]]);
  assert.equal(review(true).groups[2].rows[0].state, "Removed");
  const { send, state } = testService({ examRecords: saved }, { now: () => NOW });
  const codes = () => state.examRecords.exams.map(({ code }) => code).sort();
  const { undo } = await send({ type: "SAVE_EXAMS", records });
  assert.deepEqual(codes(), ["CSE 1111", "CSE 1112", "ENG 1011", "PHY 1101"]);
  await send({ type: "UNDO_SAVE", id: undo });
  await send({ type: "SAVE_EXAMS", records, removeMissing: true });
  assert.deepEqual(codes(), ["CSE 1111", "CSE 1112", "ENG 1011"]);
  assert.equal((await send({ type: "SAVE_EXAMS", records: {} })).ok, false);
});

test("exams of another sitting are listed as replaced", () => {
  const saved = midterm([exam("CSE 1111")]);
  const records = cleanExams({ term: "263", kind: "final", exams: [exam("CSE 1111", { date: "2027-01-30" })] });
  const now = new Date(NOW);
  const { groups, notes: said } = examsReview({ result: mergeExams(saved, records, { now }), found: { records }, saved, catalog: {} }, now);
  assert.deepEqual(groups.map(({ title }) => title), ["Final exams", "Replaced"]);
  assert.match(said[0].text, /^This replaces your saved midterm exams/);
});

/* ---------- Backup ---------- */

const classes = codes => ({ term: "263", order: codes, courses: Object.fromEntries(codes.map(code => [code, { section: "A", meetings: [] }])) });
const record = codes => ({ source: "ucam", loadedAt: 1, attempts: codes.map(code => passed(code)), marked: [] });
const file = data => readBackup(JSON.stringify({ app: "uiu-course-decoder", backup: 1, data }));

test("a restore shows now beside the file, what goes, and what stays", () => {
  const stored = { courseRecords: classes(["CSE 1111", "CSE 1112"]), academicRecord: record(["CSE 1111"]), mode: "inline" };
  const now = makeBackup(stored, { withRecord: true }).data;
  const other = classes(["CSE 1111"]);
  other.courses["CSE 1111"].section = "B";
  const { rows, removed, kept } = compareBackup(file({ courseRecords: other, mode: "tooltip" }).data, now, true);
  assert.deepEqual(rows, [{ label: "My courses", now: "2 courses, Fall 2026", file: "1 course, Fall 2026 (1 different)" },
    { label: "Results", now: "1 course", file: "Not in the file" }, { label: "Settings", now: "Yours", file: "1 different" }]);
  assert.deepEqual([removed, kept], [["My courses: CSE 1112"], "Your results stay, because the file has none."]);
  const results = compareBackup(file({ academicRecord: record(["PHY 1101"]) }).data, now, true);
  assert.deepEqual(results.removed, ["My courses: CSE 1111 and CSE 1112", "Results: CSE 1111", "Your saved name and student ID, so they cannot go with other results"]);
});

test("damaged entries are counted, and a good backup has none", () => {
  const good = { courseRecords: classes(["CSE 1111"]), userCourses: { "ART 1000": { name: "Drawing" } }, academicRecord: record(["CSE 1111"]), mode: "inline" };
  assert.equal(readBackup(JSON.stringify(makeBackup(good, { withRecord: true }))).skipped, 0);
  assert.equal(file({ ...good, userCourses: { bad: { name: "x" }, "ART 1000": { name: "Drawing" } }, academicRecord: { ...good.academicRecord, attempts: [...good.academicRecord.attempts, { code: "?" }] }, mode: "loud" }).skipped, 3);
});

test("restored results never keep the name and ID that were here, and Undo brings them back", async () => {
  const sheet = { term: "Spring 2027", name: "Test Student", studentId: "0119990042", forTerm: "271" };
  const stored = { academicRecord: record(["CSE 1111"]), studentDetails: student, advisingSheet: sheet };
  const { send, state } = testService(stored);
  assert.equal(hasPersonal(stored), true);
  await send({ type: "RESTORE_BACKUP", data: { mode: "inline" } });
  assert.deepEqual(state.studentDetails, student, "a file without results leaves them");
  await send({ type: "RESTORE_BACKUP", data: { academicRecord: record(["PHY 1101"]) } });
  assert.deepEqual([state.studentDetails, state.advisingSheet.name, state.advisingSheet.studentId, state.advisingSheet.term], [null, "", "", "Spring 2027"]);
  assert.equal(hasPersonal(state), false);
  await send({ type: "RESTORE_BACKUP", data: makeBackup(stored, { withRecord: true }).data, exact: true, personal: { student, sheet } });
  assert.deepEqual([state.studentDetails, state.advisingSheet, state.academicRecord.attempts[0].code], [student, sheet, "CSE 1111"]);
});

/* ---------- Courses from a file ---------- */

test("Undo after a course import brings back the earlier details and Trash", async () => {
  const bundled = { "CSE 1111": { name: "Programming", credits: 3 }, "CSE 1112": { name: "Lab", credits: 1 } };
  const { send, state, service } = testService({ userCourses: { "CSE 1111": { name: "Mine" } }, softDeletedCourses: ["CSE 1112"] }, { bundled });
  await service.rebuild();
  const { undo } = await send({ type: "ADD_COURSES", importBatch: true, entries: ["CSE 1111", "CSE 1112", "ART 1000"].map(code => ({ code, incoming: { name: "File" } })) });
  assert.deepEqual([state.courses["CSE 1111"].name, Object.keys(state.courses).length], ["File", 3]);
  assert.deepEqual(await send({ type: "UNDO_SAVE", id: undo }), { ok: true, kind: "courses" });
  assert.deepEqual([state.courses["CSE 1111"].name, Object.keys(state.courses), state.softDeletedCourses], ["Mine", ["CSE 1111"], ["CSE 1112"]]);
});

/* ---------- The privacy line ---------- */

test("every page that imports or reviews says where the data stays", async () => {
  const html = await readFile(new URL("../src/popup/popup.html", import.meta.url), "utf8");
  for (const view of ["from-ucam", "classes-pdf", "paste", "review", "exams", "import-courses", "backup"]) {
    const [, part] = html.split(`data-view="${view}"`);
    assert.ok(part.split('<section class="view')[0].includes(LOCAL_ONLY), view);
  }
  assert.ok(html.split('id="reviewDialog"')[1].includes(LOCAL_ONLY));
});
