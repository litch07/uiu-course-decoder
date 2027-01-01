import assert from "node:assert/strict";
import test from "node:test";
import { checkCalendar } from "../src/shared/academic-calendar.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { dayMark, dayText, gridText, itemsOn, nextItem, noTime, overlapTexts, placeText, shownItems, weekDays } from "../src/shared/day.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { withoutClassTime } from "../src/shared/timetable.js";

const meeting = (day, start, end, room = "") => ({ day, start, end, room });
const courses = {
  "CSE 1111": cleanRecord({ section: "A", meetings: [meeting("Sat", 510, 590, "305"), meeting("Tue", 510, 590, "305")] }),
  "CSE 2222": cleanRecord({ section: "B", meetings: [meeting("Tue", 671, 750, "602"), meeting("Wed", 671, 750)] })
};
const calendar = checkCalendar({ schema: 1, term: "263", audience: "ug", source: "", events: [
  { from: "2026-10-27", kind: "classes-begin", title: "Classes Begin" },
  { from: "2026-12-16", kind: "holiday", title: "Holiday: Victory Day" },
  { from: "2026-12-17", kind: "makeup", title: "Regular Wednesday Class (online)", runs: "Wed", online: true },
  { from: "2026-12-23", kind: "deadline", title: "Last Day of Course Withdrawal." },
  { from: "2026-12-24", kind: "deadline", title: "Last date of 2nd Installment", note: "A fine of Tk. 500/- will be imposed." },
  { from: "2026-12-31", kind: "makeup", title: "Regular Sunday Class (online)", runs: "Sun", online: true },
  { from: "2027-01-21", to: "2027-01-24", kind: "suspended", title: "Classes will remain suspended" },
  { from: "2027-01-25", to: "2027-02-01", kind: "final", title: "Final Exam" }
] });
const exam = (code, date, start, end, room, rooms = []) => ({ code, section: "A", date, start, end, room, rooms });
const finals = cleanExams({ term: "263", kind: "final", exams: [
  exam("CSE 1111", "2027-01-26", 540, 660, "402"), exam("CSE 2222", "2027-01-30", 540, 660, "", ["Room 1: 0112 to 0113"])] });
const data = { courses, exams: finals, calendar };
/** 22 December 2026 is a Tuesday. */
const at = (day, hour, minute = 0, month = 12) => new Date(month === 12 ? 2026 : 2027, month - 1, day, hour, minute);
const next = (now, change = {}) => {
  const item = nextItem({ ...data, ...change }, now);
  return item && [item.code, item.running ? "now" : item.date, placeText(item)];
};

test("courses without a class time lead to UCAM when none has one, else to the courses", () => {
  const bare = room => cleanRecord({ section: "A", meetings: room ? [{ room }] : [] });
  assert.equal(noTime({}), null);
  assert.equal(noTime(courses), null);
  // As version 2 left them: sections and rooms, no days.
  assert.deepEqual(noTime({ "CSE 2215": bare("305"), "CSE 3313": bare() }),
    { title: "2 courses have no class time", button: "Import from UCAM", view: "add-classes" });
  assert.deepEqual(noTime({ ...courses, "CSE 3313": bare() }),
    { title: "1 course has no class time", button: "See my courses", view: "my-courses" });
});

test("next: the class that runs or comes next, also after the last class of the day", () => {
  assert.deepEqual(next(at(22, 7)), ["CSE 1111", "2026-12-22", "Room 305"]);
  assert.deepEqual(next(at(22, 9)), ["CSE 1111", "now", "Room 305"]);
  assert.deepEqual(next(at(22, 9, 50)), ["CSE 2222", "2026-12-22", "Room 602"]);
  assert.deepEqual(next(at(22, 20)), ["CSE 2222", "2026-12-23", "No room yet"]);
  assert.deepEqual(next(at(23, 20)), ["CSE 1111", "2026-12-26", "Room 305"]);
});

test("next: looks past holidays, names online classes, and goes on to the exams", () => {
  assert.deepEqual(next(at(15, 20)), ["CSE 2222", "2026-12-17", "Online"]);
  assert.deepEqual(next(at(20, 13, 0, 1)), ["CSE 1111", "2027-01-26", "Room 402"]);
  assert.deepEqual(next(at(26, 10, 0, 1)), ["CSE 1111", "now", "Room 402"]);
  assert.deepEqual(next(at(27, 10, 0, 1)), ["CSE 2222", "2027-01-30", "Room by student ID"]);
  assert.equal(next(at(30, 12, 0, 1)), null);
  // Exams further away than the search for classes goes.
  assert.deepEqual(next(at(1, 8), { courses: {} }), ["CSE 1111", "2027-01-26", "Room 402"]);
});

test("next and the day card never disagree: an exam takes the place of that day's classes", () => {
  const early = cleanExams({ kind: "midterm", exams: [exam("CSE 2222", "2026-12-22", 840, 900, "9")] });
  const today = { ...data, exams: early };
  assert.deepEqual(itemsOn(today, "2026-12-22").map(({ code, exam: isExam }) => [code, isExam]), [["CSE 2222", true]]);
  assert.deepEqual(next(at(22, 7), { exams: early }).slice(0, 2), ["CSE 2222", "2026-12-22"]);
});

test("day card: the line under the date", () => {
  const text = (date, change = {}) => dayText({ ...data, ...change }, date);
  assert.equal(text("2026-12-22"), "");
  assert.equal(text("2026-12-25"), "No classes");
  assert.equal(text("2026-12-16"), "No classes: Victory Day");
  assert.equal(text("2026-12-17"), "Regular Wednesday classes, online");
  assert.equal(text("2026-12-31"), "Regular Sunday classes, online. You have none.");
  assert.equal(text("2027-01-26"), "Final exam");
  assert.equal(text("2027-01-25"), "No classes: Final exam");
  assert.equal(text("2026-10-20"), "Classes begin on Tue, 27 Oct");
  assert.equal(text("2026-12-25", { courses: {} }), "No exams", "only exams are saved");
});

test("week: marks for classes, exams and days off", () => {
  assert.deepEqual(["2026-12-22", "2026-12-21", "2026-12-16", "2026-12-17", "2027-01-26", "2027-01-27", "2026-10-20"].map(date => dayMark(data, date)),
    ["class", "", "off", "class", "exam", "off", ""]);
});

test("day card: classes that overlap", () => {
  const item = (code, start, end) => ({ code, start, end });
  assert.deepEqual(overlapTexts([item("A 1", 500, 600), item("A 2", 590, 700), item("A 3", 700, 800)]), ["Class clash: A 1 and A 2"]);
  assert.deepEqual(overlapTexts(itemsOn(data, "2026-12-22")), []);
});

test("the rows of a day: what is over, and the one that runs or comes next", () => {
  const rows = (date, now) => shownItems(data, date, now).map(({ code, past, next: tag }) => [code, past, tag]);
  assert.deepEqual(rows("2026-12-22", at(22, 9, 0)), [["CSE 1111", false, "Now"], ["CSE 2222", false, ""]]);
  assert.deepEqual(rows("2026-12-22", at(22, 10, 0)), [["CSE 1111", true, ""], ["CSE 2222", false, "Next"]]);
  assert.deepEqual(rows("2026-12-23", at(22, 20, 0)), [["CSE 2222", false, "Next"]]);
  assert.deepEqual(rows("2026-12-22", at(23, 7, 0)), [["CSE 1111", true, ""], ["CSE 2222", true, ""]]);
});

test("my week: the chosen day, then the six days after it that have something to say", () => {
  const days = (from, now = at(22, 10), change = {}) => weekDays({ ...data, ...change }, from, now).map(({ title, when, text, deadlines, items }) => [title, when, text, deadlines, items.length]);
  assert.deepEqual(days("2026-12-22"), [
    ["Today", "Tue, 22 Dec", "", [], 2],
    ["Tomorrow", "Wed, 23 Dec", "", ["Last Day of Course Withdrawal"], 1],
    ["Thursday", "24 Dec", "No classes", ["Last date of 2nd Installment, then a fine of Tk 500"], 0],
    ["Saturday", "26 Dec", "", [], 1]]);
  assert.deepEqual(days("2026-12-25")[0], ["Friday", "25 Dec", "No classes", [], 0], "the chosen day always shows");
  assert.deepEqual(weekDays(data, "2026-12-22", at(22, 10), "2026-12-25").map(({ date }) => date.slice(8)), ["22", "23", "24"], "no further than the last day");
  // The exam week is named once, and then only the student's own exams.
  assert.deepEqual(days("2027-01-25").map(([title, , text, , count]) => [title, text, count]),
    [["Monday", "No classes: Final exam", 0], ["Tuesday", "Final exam", 1], ["Saturday", "Final exam", 1]]);
  assert.deepEqual(days("2026-12-22", at(22, 10), { calendar: null }).map(([title]) => title), ["Today", "Tomorrow", "Saturday"]);
});

test("courses without a class time, leaving out projects", () => {
  assert.deepEqual(withoutClassTime({ ...courses, "CSE 1": cleanRecord({ meetings: [{ room: "604" }] }), "CSE 2": cleanRecord({ group: "4" }),
    "CSE 3": cleanRecord({ section: "X" }), "CSE 4": cleanRecord({}) }), ["CSE 1", "CSE 4"]);
});

test("the visual grid names a day off in short, and says nothing on an empty day", () => {
  assert.deepEqual(["2026-12-16", "2027-01-21", "2026-12-20", "2026-12-17", "2027-01-26"].map(date => gridText(data, date)),
    ["Victory Day", "Suspended", "", "Regular Wednesday classes, online", "Final exam"]);
});

test("a week that is over keeps its midterm exams once the final ones are saved", () => {
  const exams = cleanExams({ term: "263", kind: "final", exams: finals.exams, midterms: [exam("CSE 1111", "2026-12-08", 540, 600, "305")] });
  assert.deepEqual(itemsOn({ ...data, exams }, "2026-12-08").map(({ code, kind, room }) => [code, kind, room]), [["CSE 1111", "midterm", "305"]]);
  assert.equal(itemsOn({ ...data, exams }, "2027-01-26")[0].kind, "final");
});
