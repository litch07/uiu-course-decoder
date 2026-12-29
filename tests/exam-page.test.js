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
  const { subtitle, main: { title, days }, closed } = page(finals(exam("BIO 3105", "2027-01-27"), exam("CSE 2215", "2027-01-25"), exam("CSE 3411", "2027-01-27", { start: 700, end: 820, room: "" })));
  assert.deepEqual([title, subtitle], ["Final exam", "Fall 2026"]);
  assert.deepEqual(days.map(({ title, when, tag }) => [title, when, tag]), [["Mon, 25 Jan", "in 34 days", ""], ["Wed, 27 Jan", "in 36 days", "2 exams on this day"]]);
  const [first] = days[0].items;
  assert.deepEqual([first.code, first.section, first.name, first.place, first.known, first.stray], ["CSE 2215", "Section B", "Data Structures", "Room 402", true, false]);
  assert.equal(days[1].items[1].place, "No room yet");
  assert.deepEqual(closed, []);
});

test("saved exams at the same time are pointed out, and ones after each other are not", () => {
  const { days } = page(finals(exam("CSE 2215", "2027-01-25"), exam("BIO 3105", "2027-01-25", { start: 600, end: 720 }), exam("CSE 3411", "2027-01-25", { start: 720, end: 840 }), exam("CSE 2217", "2027-01-26"))).main;
  assert.deepEqual(days.map(({ clashes }) => clashes), [["Exam clash: CSE 2215 and BIO 3105"], []]);
});

test("a room that depends on the student ID shows its lines", () => {
  const [{ items: [item] }] = page(finals(exam("CSE 2215", "2027-01-25", { room: "", rooms: ["402: 011 to 020", "403: 021 to 030"] }))).main.days;
  assert.deepEqual([item.place, item.rooms], ["", ["402: 011 to 020", "403: 021 to 030"]]);
});

test("an exam of a course the student does not have is pointed out, but not without any courses", () => {
  const saved = finals(exam("CSE 9999", "2027-01-25", { title: "From the exam site" }), exam("CSE 225", "2027-01-26", { aliases: ["CSE 2215"] }));
  const [[first], [second]] = page(saved, ["CSE 2215"]).main.days.map(({ items }) => items);
  assert.deepEqual([first.stray, first.known, first.name], [true, false, "From the exam site"]);
  assert.equal(second.stray, false, "the exam site used the old code");
  assert.equal(page(saved, []).main.days[0].items[0].stray, false);
});

test("courses without a saved exam are named, and every course keeps its tentative day", () => {
  const { main, tentative } = page(finals(exam("CSE 2215", "2027-01-25")), ["CSE 2215", "CSE 2216", "ACT 1021", "CSE 3411"]);
  assert.equal(main.missing, "No exam saved for ACT 1021 and CSE 3411.", "a lab has no central exam");
  assert.match(tentative.note, /not dates/);
  assert.deepEqual(tentative.rows.map(({ code, text }) => [code, text]),
    [["CSE 2215", "Day 1, Slot T1"], ["CSE 3411", "Day 5, Slot T3"], ["CSE 2216", "No central exam"], ["ACT 1021", "Exam time not listed"]]);
  assert.equal(page(finals(exam("CSE 2215", "2027-01-25")), ["CSE 2215"]).main.missing, "");
});

test("the same tentative slot is a warning, but never for a saved exam", () => {
  const texts = (saved, codes) => page(saved, codes).tentative.warnings;
  assert.deepEqual(texts(finals(), ["CSE 3411", "CSE 2217"]), [{ kind: "danger", day: "Day 5", text: "Exam clash: CSE 3411 and CSE 2217" }]);
  assert.deepEqual(texts(finals(), ["CSE 3411", "MATH 2205"]), [{ kind: "warning", day: "Day 5", text: "2 exams on Day 5: CSE 3411 and MATH 2205" }]);
  assert.deepEqual(texts(finals(exam("CSE 2217", "2027-01-25")), ["CSE 3411", "CSE 2217"]), []);
});

/** The page from top to bottom, with closed groups in brackets. */
const order = ({ main, tentative, closed }) => [main?.title, tentative && (tentative.isMain ? "Tentative exam" : "(Tentative exam)"), ...closed.map(({ title }) => `(${title})`)].filter(Boolean);
const mine = ["CSE 2215", "BIO 3105"];
const overMid = [exam("CSE 2215", "2026-12-07"), exam("BIO 3105", "2026-12-09")];

test("order: nothing saved shows the tentative exams, and no courses either shows the empty page", () => {
  const { main, tentative, closed } = page(finals(), mine);
  assert.deepEqual([main, tentative.isMain, tentative.rows.length, closed], [null, true, 2, []]);
  assert.match(tentative.note, /Save your exam routine/);
  assert.deepEqual(order(page(finals(), [])), []);
  assert.equal(usualExamText({ examDay: "Day 2" }), "Day 2");
});

test("order: upcoming midterm exams stand above the closed tentative ones", () => {
  assert.deepEqual(order(page(midterms(exam("CSE 2215", "2026-12-23")), mine)), ["Midterm exam", "(Tentative exam)"]);
  const { tentative } = page(midterms(exam("CSE 2215", "2026-12-23")), []);
  assert.deepEqual([tentative.isMain, tentative.note], [false, "Save your classes to see their tentative exam days."], "the check for new slots has its place without courses too");
});

test("order: finished midterm exams are closed, and the tentative ones are for the finals", () => {
  const { subtitle, tentative, closed } = page(midterms(...overMid), mine);
  assert.deepEqual(order(page(midterms(...overMid), mine)), ["Tentative exam", "(Midterm exam (finished))"]);
  assert.equal(subtitle, "Fall 2026");
  assert.match(tentative.note, /for the final exam, not dates/);
  assert.deepEqual([closed[0].items.length, closed[0].items[0].when], [2, "Mon, 7 Dec, 9:00 AM"]);
  assert.doesNotMatch(page(midterms(...overMid), mine, { term: "271" }).tentative.note, /final/, "a new trimester starts with its midterm exams");
});

test("order: upcoming final exams stand above the closed tentative and midterm ones", () => {
  const saved = cleanExams({ ...finals(exam("CSE 2215", "2027-01-25"), exam("BIO 3105", "2027-01-27")), midterms: overMid });
  assert.deepEqual(order(page(saved, mine)), ["Final exam", "(Tentative exam)", "(Midterm exam (finished))"]);
  assert.deepEqual(order(page(finals(exam("CSE 2215", "2027-01-25")), mine)), ["Final exam", "(Tentative exam)"]);
});

test("order: finished final exams are closed, with or without courses", () => {
  const saved = finals(...overMid);
  assert.deepEqual(order(page(saved, mine)), ["Tentative exam", "(Final exam (finished))"]);
  const { tentative } = page(saved, []);
  assert.deepEqual([tentative.isMain, tentative.rows, tentative.note], [true, [], "Save your exam routine when UIU publishes it."]);
  assert.deepEqual(order(page(cleanExams({ ...saved, midterms: overMid }), mine)), ["Tentative exam", "(Final exam (finished))", "(Midterm exam (finished))"]);
  assert.deepEqual(order(page(cleanExams({ exams: overMid }), mine)), ["Tentative exam", "(Exam (finished))"], "the exam site did not say which");
});

test("order: exams are finished when the last one ends, not at the start of its day", () => {
  const last = midterms(exam("CSE 2215", "2026-12-20"), exam("BIO 3105", "2026-12-22", { start: 540, end: 660 }));
  const at = (hours, minutes = 0) => order(examPage({ saved: last, codes: mine, catalog, term: "263" }, new Date(2026, 11, 22, hours, minutes)));
  assert.deepEqual(at(8), ["Midterm exam", "(Tentative exam)", "(Past exams)"]);
  assert.deepEqual(at(10, 59), ["Midterm exam", "(Tentative exam)", "(Past exams)"], "it is running");
  assert.deepEqual(at(11), ["Tentative exam", "(Midterm exam (finished))"]);
});

test("in the middle of the exams, the days that are over go below", () => {
  const { main: { days }, closed: [past] } = page(finals(exam("CSE 2215", "2026-12-20"), exam("BIO 3105", "2026-12-22", { start: 480, end: 540 }), exam("CSE 3411", "2026-12-24")));
  assert.deepEqual(days.map(({ when, title }) => [when, title]), [["Today", "Tue, 22 Dec"], ["in 2 days", "Thu, 24 Dec"]]);
  assert.deepEqual([past.title, past.items.length], ["Past exams", 1]);
});
