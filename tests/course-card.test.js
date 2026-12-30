import assert from "node:assert/strict";
import test from "node:test";
import { courseCard } from "../src/shared/course-card.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { pageClass } from "../src/shared/page-class.js";

const course = { key: "CSE 3313", name: "Computer Architecture", credits: 3 };
const record = cleanRecord({ section: "A", meetings: [{ day: "Sat", start: 671, end: 750, room: "602" }, { day: "Tue", start: 671, end: 750, room: "602" }] });
/** 24 December 2026 is a Thursday. */
const now = new Date(2026, 11, 24, 9);
const today = "2026-12-24";
const [exam] = cleanExams({ exams: [{ code: "CSE 3313", section: "A", date: "2027-01-30", start: 540, end: 660, room: "604" }] }).exams;
const final = { ...exam, kind: "final" };
const row = (label, main, sub = "", room) => ({ label, items: [room === undefined ? { main, sub } : { main, sub, room }] });
const needs = (states, extra = {}) => ({ courses: states.map(([code, name, state]) => ({ code, name, credits: 3, state })), none: false, note: "", ...extra });

test("card: section, next class with its room, exam and what the course needs", () => {
  const card = courseCard({ course, own: pageClass(record, "A", now, null, final), usual: "Day 4, Slot T2", exam: final,
    needs: needs([["CSE 1325", "Digital Logic Design", "done"]]) }, today);
  assert.deepEqual([card.name, card.code, card.facts], ["Computer Architecture", "CSE 3313", ["3 credits", "Section A"]]);
  assert.deepEqual(card.rows, [
    row("Next class", "Sat, 11:11 AM", "", "602"),
    row("Final exam", "Sat, 30 Jan", "9:00 – 11:00 AM", "604"),
    row("Prerequisites", "Digital Logic Design", "CSE 1325 · 3 credits · Done")
  ]);
});

test("card: a course the student does not have shows only what is switched on", () => {
  assert.deepEqual(courseCard({ course }, today), { name: "Computer Architecture", code: "CSE 3313", facts: ["3 credits"], rows: [] });
  assert.equal(courseCard({ course: { ...course, credits: 1 } }, today).facts[0], "1 credit");
  assert.deepEqual(courseCard({ course, usual: "", needs: needs([]), oldCode: "CSI 313" }, today).rows,
    [row("Tentative exam", "Not listed"), row("Prerequisites", "Not listed"), row("Previous code", "CSI 313")]);
  assert.deepEqual(courseCard({ course, needs: needs([], { none: true }) }, today).rows, [row("Prerequisites", "No prerequisites")]);
});

test("card: another section names the student's own, without rooms", () => {
  assert.deepEqual(courseCard({ course, own: pageClass(record, "B", now) }, today), {
    name: "Computer Architecture", code: "CSE 3313", facts: ["3 credits", "Section B"], rows: [row("Your section", "A")] });
});

test("card: an unknown room is said, online classes have none, and rooms without times are listed", () => {
  const next = { when: "Today, 8:30 AM", room: "", online: false };
  const own = { section: "A", yourSection: "", classes: [], next, exam: null };
  assert.deepEqual(courseCard({ course, own }, today).rows, [row("Next class", "Today, 8:30 AM", "No room yet", "")]);
  assert.deepEqual(courseCard({ course, own: { ...own, next: { ...next, online: true } } }, today).rows,
    [{ label: "Next class", items: [{ main: "Today, 8:30 AM", sub: "", room: "", online: true }] }]);
  assert.deepEqual(courseCard({ course, own: { ...own, next: null, classes: [{ when: "", room: "604" }] } }, today).rows, [row("Class", "", "", "604")]);
});

test("card: after the exam the usual day comes back, and a room by student ID is said", () => {
  assert.deepEqual(courseCard({ course, usual: "Day 4", exam: { ...final, date: "2026-12-05", kind: "midterm" } }, today).rows,
    [row("Tentative exam", "Day 4", "Midterm was on Sat, 5 Dec")]);
  assert.deepEqual(courseCard({ course, exam: { ...exam, kind: "", room: "", rooms: ["501 (x)"] } }, today).rows,
    [row("Exam", "Sat, 30 Jan", "9:00 – 11:00 AM. Room by student ID", "")]);
});

test("card: more than three courses are one line, and a note stands with them", () => {
  const many = needs([["A 1", "a", "done"], ["B 2", "b", "not done"], ["C 3", "c", ""], ["D 4", "d", ""]], { note: "Minimum 85 credits" });
  assert.deepEqual(courseCard({ course, needs: many }, today).rows[0].items,
    [{ main: "A 1 (done), B 2 (not done), C 3, D 4", sub: "" }, { main: "", sub: "Minimum 85 credits" }]);
  assert.deepEqual(courseCard({ course, needs: needs([], { note: "Minimum 85 credits" }) }, today).rows, [row("Prerequisites", "Minimum 85 credits")]);
});
