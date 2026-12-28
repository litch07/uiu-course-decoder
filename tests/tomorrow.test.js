import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { namesSection, pageClass } from "../src/shared/page-class.js";
import { IMAGE_SHAPES, imageLayout, wrapLines } from "../src/shared/timetable-image.js";
import {
  changedReminder, cleanReminder, DEFAULT_REMINDER_TIME, nextReminder, reminderDue, tomorrowBrief
} from "../src/shared/tomorrow.js";
import { fallCalendar } from "./helpers.js";

const calendar = fallCalendar();
const courses = {
  "CSE 3711": cleanRecord({ section: "E", meetings: [{ day: "Sat", start: 831, end: 910, room: "328" }, { day: "Tue", start: 831, end: 910, room: "330" }] }),
  "CSE 3421": cleanRecord({ section: "B", meetings: [{ day: "Sat", start: 510, end: 590, room: "501" }, { day: "Tue", start: 510, end: 590, room: "501" }] })
};
const names = { "CSE 3711": "Computer Networks", "CSE 3421": "Software Engineering", "CSE 4889": "Machine Learning" };
const exams = cleanExams({ term: "263", kind: "midterm", exams: [
  { code: "CSE 4889", aliases: ["CSE 489"], section: "A", date: "2026-12-05", start: 870, end: 990, room: "403" },
  { code: "CSE 3711", section: "E", date: "2026-12-09", start: 540, end: 660, room: "", rooms: ["309 (011 to 012)", "310 (013 to 014)"] }
] });
const brief = (today, values = {}) => tomorrowBrief({ courses, exams: cleanExams(), calendar, nameOf: code => names[code] ?? "", ...values }, today);
const texts = (...args) => brief(...args)?.lines.map(({ text }) => text) ?? null;

test("tomorrow: a normal day names the first class and its room", () => {
  assert.deepEqual(texts("2026-11-16"), ["2 classes, first at 8:30 AM: Software Engineering, Room 501"]);
  assert.equal(brief("2026-11-16").date, "2026-11-17");
});

test("tomorrow: one class", () => {
  assert.deepEqual(texts("2026-11-16", { courses: { "CSE 3711": courses["CSE 3711"] } }), ["1 class at 1:51 PM: Computer Networks, Room 330"]);
});

test("tomorrow: 4 Nov, a make-up day runs Saturday's classes online", () => {
  assert.deepEqual(texts("2026-11-04"), [
    "Saturday's classes, all online. No classes on campus", "2 classes, first at 8:30 AM: Software Engineering, Online",
    "Last day to apply for Grade Change of a course (if any) of Summer 2026 Trimester: today"
  ]);
});

test("tomorrow: 14 and 15 Dec, an installment date and a holiday", () => {
  assert.deepEqual(texts("2026-12-14"), ["2 classes, first at 8:30 AM: Software Engineering, Room 501",
    "Last date of 2nd Installment: tomorrow, then a fine of Tk 500"]);
  assert.deepEqual(texts("2026-12-15"), ["No classes: Victory Day", "Last date of 2nd Installment: today, then a fine of Tk 500"]);
  assert.equal(brief("2026-12-15").quiet, false);
});

test("tomorrow: 4 Dec, mid-terms start, with and without saved exams", () => {
  assert.deepEqual(texts("2026-12-04"), ["Mid-Term Exam: starts tomorrow. Check your rooms"]);
  assert.deepEqual(texts("2026-12-04", { exams }), ["Exam: Machine Learning, 2:30 PM, Room 403", "Mid-Term Exam: starts tomorrow"]);
  assert.deepEqual(texts("2026-12-08", { exams }), ["Exam: Computer Networks, 9:00 AM, find your room by student ID"]);
  assert.ok(texts("2026-11-28").includes("Mid-Term Exam: starts Sat, 5 Dec, in 7 days"));
});

test("tomorrow: days that are not worth a notification, and nothing to say", () => {
  assert.equal(brief("2026-11-17").quiet, true); // Wednesday, no classes
  assert.equal(brief("2026-12-06", { exams }).quiet, true); // an ordinary day of the exam week
  assert.equal(brief("2026-11-17", { courses: {} }), null);
  assert.equal(brief("2026-11-16", { courses: {}, calendar: null }), null);
  assert.equal(brief("2027-02-04"), null);
});

test("reminder: once a day, at the chosen time, never late for a past day", () => {
  assert.deepEqual(cleanReminder(null), { on: false, time: DEFAULT_REMINDER_TIME, shownOn: "" });
  assert.equal(cleanReminder({ on: true, time: 5000 }).time, DEFAULT_REMINDER_TIME);
  const reminder = cleanReminder({ on: true, time: 20 * 60 });
  assert.equal(reminderDue(reminder, new Date(2026, 11, 14, 19, 59)), false);
  assert.equal(reminderDue(reminder, new Date(2026, 11, 14, 20, 0)), true);
  assert.equal(reminderDue(reminder, new Date(2026, 11, 14, 23, 30)), true);
  assert.equal(reminderDue({ ...reminder, shownOn: "2026-12-14" }, new Date(2026, 11, 14, 23, 30)), false);
  assert.equal(reminderDue({ ...reminder, shownOn: "2026-12-14" }, new Date(2026, 11, 15, 9, 0)), false);
  assert.equal(reminderDue({ ...reminder, on: false }, new Date(2026, 11, 14, 21, 0)), false);
  assert.equal(nextReminder(reminder, new Date(2026, 11, 14, 19, 0)), new Date(2026, 11, 14, 20, 0).getTime());
  assert.equal(nextReminder(reminder, new Date(2026, 11, 14, 20, 0)), new Date(2026, 11, 15, 20, 0).getTime());
  assert.equal(changedReminder(reminder, new Date(2026, 11, 14, 21, 0)).shownOn, "2026-12-14");
  assert.equal(changedReminder({ ...reminder, shownOn: "2026-12-14" }, new Date(2026, 11, 14, 19, 0)).shownOn, "");
});

test("pages: a saved exam is shown until its day is over, only for the student's section", () => {
  const now = new Date(2026, 11, 8, 10, 0);
  const exam = exams.exams[0];
  assert.equal(pageClass(undefined, "", now, calendar, exam), null); // its day is over
  const early = new Date(2026, 11, 1, 10, 0);
  assert.equal(pageClass(undefined, "", early, calendar, exam).exam, exam);
  assert.deepEqual(pageClass(undefined, "B", early, calendar, exam),
    { section: "B", yourSection: "A", classes: [], next: null, exam: null });
  assert.equal(pageClass(courses["CSE 3711"], "E", early, calendar, exams.exams[1]).exam, exams.exams[1]);
});

test("pages: a project course from the registration PDF is not taken for another section", () => {
  assert.equal(pageClass(cleanRecord({ section: "X" }), "J").yourSection, "");
  assert.equal(pageClass(cleanRecord({ section: "J", group: "262-070" }), "B").yourSection, "J");
});

test("pages: the section column of an exam routine", () => {
  assert.equal(namesSection("E", "E"), true);
  assert.equal(namesSection("A, B, E", "E"), true);
  assert.equal(namesSection("A, B", "E"), false);
  assert.equal(namesSection("A - F", "C"), null);
  assert.equal(namesSection("A to F", "C"), null);
  assert.equal(namesSection("All sections", "C"), null);
  assert.equal(namesSection("", "C"), null);
  assert.equal(namesSection("A", ""), null);
});

test("timetable image: 6 days with 8 classes stay inside the picture", () => {
  const days = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu"];
  const full = Object.fromEntries(Array.from({ length: 8 }, (_, index) => ["CSE 100" + index,
    cleanRecord({ section: "A", meetings: days.map(day => ({ day, start: 510 + index * 80, end: 590 + index * 80, room: "501" })) })]));
  for (const size of Object.values(IMAGE_SHAPES)) {
    const { blocks, days: columns, grid } = imageLayout(full, size);
    assert.equal(columns.length, 6);
    assert.equal(blocks.length, 48);
    for (const { x, y, width, height } of blocks) {
      assert.ok(x >= grid.x && y >= grid.y && x + width <= grid.x + grid.width + 0.01 && y + height <= grid.y + grid.height + 0.01);
    }
    assert.ok(grid.y + grid.height + 50 < size.height);
  }
  assert.equal(imageLayout({ "CSE 1111": cleanRecord({ section: "A" }) }, IMAGE_SHAPES.phone), null);
});

test("timetable image: a long name goes on more lines, and ends with … when there is no room", () => {
  const measure = text => text.length;
  const name = "Data Structure and Algorithms I";
  assert.deepEqual(wrapLines(name, measure, 14, 3), ["Data Structure", "and Algorithms", "I"]);
  assert.deepEqual(wrapLines(name, measure, 14, 2), ["Data Structure", "and Algorithm…"]);
  assert.deepEqual(wrapLines("Electromagnetics", measure, 5, 2), ["Electromagnetics"], "one long word is drawn smaller, not cut");
  assert.deepEqual(wrapLines("", measure, 14, 2), []);
});
