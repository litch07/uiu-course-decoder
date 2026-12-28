import assert from "node:assert/strict";
import test from "node:test";
import { examPage, usualExamText } from "../src/shared/exam-page.js";
import { cleanExams } from "../src/shared/exam-records.js";

const catalog = {
  "CSE 2215": { name: "Data Structures", examDay: "Day 1", examSlot: "T1" }, "BIO 3105": { name: "Biology", examDay: "Day 3", examSlot: "T2" },
  "CSE 3411": { name: "System Analysis", examDay: "Day 5", examSlot: "T3" }, "CSE 2217": { name: "Algorithms", examDay: "Day 5", examSlot: "T3" },
  "MATH 2205": { name: "Statistics", examDay: "Day 5", examSlot: "T1" }, "CSE 2216": { name: "Lab", examDay: "In-Class" }, "ACT 1021": { name: "Accounting" }
};
const exam = (code, date, more = {}) => ({ code, section: "B", date, start: 540, end: 660, room: "402", ...more });
const finals = (...exams) => cleanExams({ term: "263", kind: "final", savedAt: 1, exams });
const midterms = (...exams) => cleanExams({ term: "263", kind: "midterm", savedAt: 1, exams });
const now = new Date(2026, 11, 22, 10, 0);
const page = (saved, codes = Object.keys(catalog), more = {}) => examPage({ saved, codes, catalog, term: "263", ...more }, now);

test("saved exams are grouped by day, and each day says how far away it is", () => {
  const { ahead, subtitle, days, past } = page(finals(exam("BIO 3105", "2027-01-27"), exam("CSE 2215", "2027-01-25"), exam("CSE 3411", "2027-01-27", { start: 700, end: 820, room: "" })));
  assert.equal(ahead, true);
  assert.equal(subtitle, "Finals, Fall 2026");
  assert.deepEqual(days.map(({ title, when, tag }) => [title, when, tag]), [["Mon, 25 Jan", "in 34 days", ""], ["Wed, 27 Jan", "in 36 days", "2 exams on this day"]]);
  const [first] = days[0].items;
  assert.deepEqual([first.code, first.section, first.name, first.place, first.known, first.stray], ["CSE 2215", "Section B", "Data Structures", "Room 402", true, false]);
  assert.equal(days[1].items[1].place, "No room yet");
  assert.equal(past, null);
});

test("saved exams at the same time are pointed out, and ones after each other are not", () => {
  const { days } = page(finals(exam("CSE 2215", "2027-01-25"), exam("BIO 3105", "2027-01-25", { start: 600, end: 720 }), exam("CSE 3411", "2027-01-25", { start: 720, end: 840 }), exam("CSE 2217", "2027-01-26")));
  assert.deepEqual(days.map(({ clashes }) => clashes), [["CSE 2215 and BIO 3105 are at the same time"], []]);
});

test("a room that depends on the student ID shows its lines", () => {
  const [{ items: [item] }] = page(finals(exam("CSE 2215", "2027-01-25", { room: "", rooms: ["402: 011 to 020", "403: 021 to 030"] }))).days;
  assert.deepEqual([item.place, item.rooms], ["", ["402: 011 to 020", "403: 021 to 030"]]);
});

test("an exam of a course the student does not have is pointed out, but not without any courses", () => {
  const saved = finals(exam("CSE 9999", "2027-01-25", { title: "From the exam site" }), exam("CSE 225", "2027-01-26", { aliases: ["CSE 2215"] }));
  const [[first], [second]] = page(saved, ["CSE 2215"]).days.map(({ items }) => items);
  assert.deepEqual([first.stray, first.known, first.name], [true, false, "From the exam site"]);
  assert.equal(second.stray, false, "the exam site used the old code");
  assert.equal(page(saved, []).days[0].items[0].stray, false);
});

test("courses without a saved exam keep their usual day, called usual", () => {
  const { usual } = page(finals(exam("CSE 2215", "2027-01-25")), ["CSE 2215", "CSE 2216", "ACT 1021", "CSE 3411"]);
  assert.equal(usual.title, "No exam saved");
  assert.match(usual.note, /not dates/);
  assert.deepEqual(usual.rows.map(({ code, text }) => [code, text]), [["CSE 3411", "Day 5, Slot T3"], ["CSE 2216", "No central exam"], ["ACT 1021", "Exam time not listed"]]);
  assert.equal(page(finals(exam("CSE 2215", "2027-01-25")), ["CSE 2215"]).usual, null);
});

test("the same usual slot is a warning, but never for a saved exam", () => {
  const texts = (saved, codes) => page(saved, codes).usual.warnings;
  assert.deepEqual(texts(finals(), ["CSE 3411", "CSE 2217"]), [{ kind: "danger", text: "Same usual exam slot: CSE 3411 and CSE 2217" }]);
  assert.deepEqual(texts(finals(), ["CSE 3411", "MATH 2205"]), [{ kind: "warning", text: "2 exams on Day 5: CSE 3411 and MATH 2205" }]);
  assert.deepEqual(texts(finals(exam("CSE 2217", "2027-01-25")), ["CSE 3411", "CSE 2217"]), []);
});

test("saved exams that are over are closed, and the usual days are for the next ones", () => {
  const { ahead, subtitle, days, usual, past } = page(midterms(exam("CSE 2215", "2026-12-07"), exam("BIO 3105", "2026-12-09")), ["CSE 2215", "BIO 3105"]);
  assert.deepEqual([ahead, subtitle, days.length], [false, "Fall 2026", 0]);
  assert.equal(usual.title, "Usual days for the finals");
  assert.equal(usual.rows.length, 2);
  assert.deepEqual([past.title, past.count, past.items[0].when], ["Mid-term exams, over", "2 exams", "Mon, 7 Dec, 9:00 AM"]);
  assert.equal(page(midterms(exam("CSE 2215", "2026-12-07")), ["CSE 2215"], { term: "271" }).usual.title, "Usual exam days", "a new trimester starts with its mid-terms");
  assert.equal(page(finals(exam("CSE 2215", "2026-12-07")), []).usual.title, "Your next exams");
});

test("in the middle of the exams, the days that are over go below", () => {
  const { days, past } = page(finals(exam("CSE 2215", "2026-12-20"), exam("BIO 3105", "2026-12-22", { start: 480, end: 540 }), exam("CSE 3411", "2026-12-24")));
  assert.deepEqual(days.map(({ when, title }) => [when, title]), [["Today", "Tue, 22 Dec"], ["in 2 days", "Thu, 24 Dec"]]);
  assert.deepEqual([past.title, past.count], ["Exams that are over", "1 exam"]);
});

test("nothing saved shows the usual days, and no courses either shows the empty page", () => {
  assert.equal(page(finals(), ["CSE 2215"]).usual.title, "Usual exam days");
  assert.deepEqual([page(finals(), []).usual, page(finals(), []).past], [null, null]);
  assert.equal(usualExamText({ examDay: "Day 2" }), "Day 2");
});
