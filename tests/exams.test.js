import assert from "node:assert/strict";
import test from "node:test";
import { cleanExams, currentExams, daysLeft, examDays, nextExam } from "../src/shared/exam-records.js";
import { examColumns, longId, parseExam, parseNotice, pickRoom } from "../src/shared/examcon.js";
import { KEYS, MESSAGES } from "../src/shared/storage.js";
import { fixture, testService } from "./helpers.js";

const page = fixture("examcon.html");
const strip = html => html.replace(/<[^>]+>/g, "").trim();
const cells = row => [...row.matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map(match => match[1]);
const [header, ...rows] = [...page.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(match => cells(match[1]));
const notice = parseNotice(strip(page.match(/<p>.*<\/p>/)[0]));
const columns = examColumns(header.map(strip));

function readPage(options) {
  const exams = rows.map(row => parseExam({
    ...Object.fromEntries(Object.entries(columns).map(([name, column]) => [name, strip(row[column])])),
    room: row[columns.room].split("<br>").map(strip)
  }, options));
  return cleanExams({ term: notice.term, kind: notice.kind, exams });
}

test("examcon: reads the notice line", () => {
  assert.deepEqual(notice, { kind: "midterm", id: "0119990042", term: "263" });
  assert.equal(parseNotice("The Final Exam schedule of Test (Student) (011998042) for the Spring 2027").id, "011998042");
  assert.equal(parseNotice("The Final Exam schedule of Test (Student) (011998042) for the Spring 2027").kind, "final");
  assert.equal(parseNotice("Exam schedule"), null);
});

test("examcon: only a table with every column is an exam routine", () => {
  assert.deepEqual(columns, { codes: 1, section: 2, title: 3, date: 4, time: 5, room: 6 });
  assert.equal(examColumns(["C. Code", "Section", "Course Title", "Exam Date", "Time"]), null);
});

test("examcon: picks the student's room, or lists every room when none fits", () => {
  const { exams } = readPage({ id: notice.id, mine: ["MATH 1151"] });
  assert.deepEqual(exams.map(({ code, date, start, end, room }) => [code, date, start, end, room]), [
    ["CSE 1111", "2026-12-05", 540, 660, "402"],
    ["PHY 1101", "2026-12-09", 690, 810, ""],
    ["MATH 1151", "2026-12-09", 870, 990, "302"]
  ]);
  assert.deepEqual(exams[1].rooms, ["501 (0119990100-0119990140)", "502 (0119990141-0119990180)"]);
  assert.deepEqual(exams[2].aliases, ["MATH 151", "MATH 183"]);
  assert.ok(readPage({}).exams.every(({ room, rooms }) => !room && rooms.length === 2), "without an ID every room is listed");
});

test("examcon: older IDs with 9 digits compare with newer ones", () => {
  assert.equal(longId("011182034"), "0111820034");
  assert.deepEqual(pickRoom(["301 (011182001-0111820050)", "302 (0111820051-0112330010)"], "011182034"), { room: "301", rooms: [] });
  assert.deepEqual(pickRoom(["Lab 2"], ""), { room: "Lab 2", rooms: [] });
  const overlapping = ["301 (0119990001-0119990050)", "302 (0119990040-0119990090)"];
  assert.deepEqual(pickRoom(overlapping, "0119990042"), { room: "", rooms: overlapping }, "two rooms fit, so both are shown");
  assert.deepEqual(pickRoom(["301 (0119990001-0119990050)"], "0119990099"), { room: "", rooms: ["301 (0119990001-0119990050)"] });
});

test("examcon: names a shared exam by the student's own course, then by the catalog", () => {
  const exam = { codes: "CSE 323/CSE 3711/EEE 4413", section: "A", title: "Computer Networks", date: "2026-12-05", time: "09:00 AM - 11:00 AM", room: ["401"] };
  assert.equal(parseExam(exam, { mine: ["EEE 4413"], catalog: { "CSE 3711": {} } }).code, "EEE 4413");
  assert.equal(parseExam(exam, { catalog: { "CSE 3711": {} } }).code, "CSE 3711");
  assert.equal(parseExam(exam).code, "CSE 323");
  assert.equal(parseExam({ ...exam, codes: "cse323 / CSE3711" }, { mine: ["CSE 3711"] }).code, "CSE 3711", "codes without a space match too");
});

test("saved exams hold no name or student ID", async () => {
  const { service, state } = testService({});
  const records = { ...readPage({ id: notice.id }), id: notice.id, name: "Test Student" };
  assert.equal((await service.handle({ type: MESSAGES.saveExams, records })).ok, true);
  const saved = JSON.stringify(state[KEYS.examRecords]);
  assert.ok(!saved.includes("0119990042") && !saved.includes("Test Student"));
  assert.equal((await service.handle({ type: MESSAGES.saveExams, records: { exams: [{ code: "x" }] } })).ok, false);
  assert.equal(JSON.stringify(state[KEYS.examRecords]), saved, "a page without exams changes nothing");
});

test("saved exams stay until the day of the last one", () => {
  const records = readPage({ id: notice.id });
  assert.equal(currentExams(records, "2026-12-09").exams.length, 3);
  assert.equal(currentExams(records, "2026-12-10").exams.length, 0);
  assert.deepEqual(examDays(records).map(({ date, exams }) => [date, exams.length]), [["2026-12-05", 1], ["2026-12-09", 2]]);
  assert.deepEqual(["2026-12-04", "2026-12-05", "2026-12-08", "2026-12-12"].map(date => daysLeft(date, "2026-12-05")), ["Done", "Today", "in 3 days", "in 7 days"]);
  assert.equal(nextExam(records, new Date(2026, 11, 5, 10, 59)).code, "CSE 1111");
  assert.deepEqual([nextExam(records, new Date(2026, 11, 5, 11)).code, nextExam(records, new Date(2026, 11, 5, 11)).days], ["PHY 1101", 4]);
  assert.equal(nextExam(records, new Date(2026, 11, 9, 17)), null);
});

test("broken saved exams are left out", () => {
  const good = { code: "CSE 1111", date: "2026-12-05", start: 540, end: 660 };
  const { exams, kind } = cleanExams({ kind: "constructor", exams: [good, null, { ...good, date: "soon" }, { ...good, start: 700 }, { ...good, code: "<b>" }] });
  assert.deepEqual([exams.length, kind], [1, "midterm"]);
  assert.deepEqual(cleanExams("x").exams, []);
});
