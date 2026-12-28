import assert from "node:assert/strict";
import test from "node:test";
import { checkCalendar } from "../src/shared/academic-calendar.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { calendarFigures, examFigures, todayFigures, weekFigures, weeksAhead } from "../src/shared/trimester-figures.js";

const meeting = (day, start, end, room = "305") => ({ day, start, end, room });
const courses = {
  "CSE 1111": cleanRecord({ section: "A", meetings: [meeting("Sat", 510, 590), meeting("Tue", 510, 590)] }),
  "CSE 2222": cleanRecord({ section: "B", meetings: [meeting("Tue", 671, 750, "602"), meeting("Wed", 671, 750)] })
};
const calendar = checkCalendar({ schema: 1, term: "263", audience: "ug", source: "", events: [
  { from: "2026-10-27", kind: "classes-begin", title: "Classes Begin" },
  { from: "2026-12-23", kind: "deadline", title: "Last Day of Course Withdrawal" },
  { from: "2026-12-25", kind: "holiday", title: "Holiday: Christmas Day" },
  { from: "2026-12-31", kind: "makeup", title: "Regular Saturday Class (online)", runs: "Sat", online: true },
  { from: "2027-01-21", to: "2027-01-24", kind: "suspended", title: "Classes will remain suspended" },
  { from: "2027-01-25", to: "2027-02-01", kind: "final", title: "Final Exam" }
] });
const exam = (code, date, start = 540) => ({ code, section: "A", date, start, end: start + 120, room: "402", rooms: [] });
const finals = cleanExams({ term: "263", kind: "final", exams: [exam("CSE 1111", "2027-01-26"), exam("CSE 2222", "2027-01-30"), exam("CSE 3333", "2027-01-30", 700)] });
const none = cleanExams();
const data = { courses, exams: finals, calendar };
/** 22 December 2026 is a Tuesday. */
const at = (day, hour = 9, month = 12) => new Date(month === 12 ? 2026 : 2027, month - 1, day, hour);
const short = figures => figures.map(({ value, text, warning }) => `${value} / ${text}${warning ? " !" : ""}`);

test("before anything is saved, the calendar of UIU gives the numbers", () => {
  const empty = { courses: {}, exams: none, calendar };
  assert.deepEqual(short(calendarFigures(empty, at(22))), ["Tomorrow / Last Day of Course Withdrawal !", "Fri, 25 Dec / no classes: Christmas Day", "34 days / to the Final Exam"]);
  assert.deepEqual(short(calendarFigures(empty, at(22, 9, 1))), ["Today / no classes", "3 days / to the Final Exam"]);
  assert.deepEqual(short(calendarFigures(empty, at(27, 9, 1))), ["Now / Final Exam"]);
  assert.deepEqual(calendarFigures({ ...empty, calendar: null }, at(22)), []);
});

test("today: the next class with its room, what is left, and the next exam", () => {
  assert.deepEqual(short(todayFigures(data, at(22, 8))), ["CSE 1111 in Room 305 / next class, in 30 min", "2 classes / today, until 12:30 PM", "35 days / to your next exam, CSE 1111"]);
  assert.deepEqual(short(todayFigures(data, at(22, 12)).slice(0, 2)), ["CSE 2222 in Room 602 / now, until 12:30 PM", "1 class / left today, until 12:30 PM"]);
  assert.deepEqual(short(todayFigures(data, at(22, 20)).slice(0, 2)), ["CSE 2222 in Room 305 / next class, tomorrow", "Nothing / left today"]);
  assert.equal(short(todayFigures(data, at(25)))[1], "Nothing / today: Christmas Day");
  assert.deepEqual(short(todayFigures(data, at(26, 8, 1))), ["CSE 1111 in Room 402 / next exam, in 1 h", "1 exam / today, until 11:00 AM", "4 days / to your next exam, CSE 2222"]);
  assert.deepEqual(short(todayFigures({ courses: {}, exams: none, calendar: null }, at(22))), []);
});

test("a week: its classes, its exams and the days that are not normal", () => {
  assert.deepEqual(short(weekFigures(data, "2026-12-22")), ["4 classes / on 3 days, 5 h 18 min", "Fri, 25 Dec / Christmas Day"]);
  assert.deepEqual(short(weekFigures(data, "2026-12-31")), ["5 classes / on 4 days, 6 h 38 min", "Thu, 31 Dec / Saturday's classes, online"]);
  assert.deepEqual(short(weekFigures(data, "2027-01-26")), ["1 exam / on 1 day, 2 h", "2 days / No classes", "5 days / Final Exam"]);
  assert.deepEqual(short(weekFigures({ ...data, exams: none }, "2027-01-30")), ["No classes / in this week", "3 days / Final Exam"]);
});

test("the exams still to come, and days with more than one", () => {
  assert.deepEqual(short(examFigures(data, [], {}, at(22))), ["35 days / to your next exam, CSE 1111", "3 exams / on 2 days", "2 exams / on Sat, 30 Jan !", "Sat, 30 Jan / your last exam"]);
  assert.deepEqual(short(examFigures(data, [], {}, at(29, 9, 1))), ["Tomorrow / is your next exam, CSE 2222", "2 exams / on 1 day", "2 exams / on Sat, 30 Jan !"]);
  const catalog = { "A 1": { name: "a", examDay: "Day 5", examSlot: "T1" }, "A 2": { name: "b", examDay: "Day 5", examSlot: "T2" }, "A 3": { name: "c", examDay: "In-Class" } };
  assert.deepEqual(short(examFigures({ ...data, exams: none }, ["A 1", "A 2", "A 3"], catalog, at(22))),
    ["34 days / to the Final Exam", "2 courses / with a usual exam day", "2 exams / usually on Day 5 !"]);
});

test("the next weeks start on Saturday and end with the calendar", () => {
  const weeks = weeksAhead(calendar, at(22));
  assert.equal(weeks.length, 6);
  assert.deepEqual([weeks[0][0].date, weeks[0][0].past, weeks[0][3].today], ["2026-12-19", true, true]);
  assert.deepEqual(weeks[0].slice(4).map(({ text, kind }) => [text, kind]), [["Last Day of Course Withdrawal", "date"], ["", ""], ["Christmas Day", "off"]]);
  assert.deepEqual([weeks[1][5].text, weeks[1][5].kind], ["Saturday's classes, online", "makeup"]);
  assert.deepEqual(weeks[5].map(({ kind }) => kind), ["off", "off", "exam", "exam", "exam", "exam", "exam"]);
  assert.equal(weeksAhead(calendar, at(26, 9, 1)).length, 2, "nothing is known after the last date");
  assert.deepEqual(weeksAhead(null), []);
});
