import assert from "node:assert/strict";
import test from "node:test";
import { sheetLines } from "../src/shared/advising-sheet.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { calendarPage, dateRange, eventDays, examGrid, examSets, examSheetTitle, gridPage, routineGrid, routinePage, weekNotes, weekPage, weekRange } from "../src/shared/print-pages.js";

const meeting = (day, start, end, room = "") => ({ day, start, end, room });
const courses = {
  "CSE 3711": cleanRecord({ section: "E", meetings: [meeting("Sat", 831, 910, "328"), meeting("Tue", 831, 910, "330")] }),
  "MATH 1151": cleanRecord({ section: "B", meetings: [meeting("Sat", 591, 670)] }),
  "CSE 4889": cleanRecord({ section: "A" })
};
const event = (from, kind, title, more = {}) => ({ from, kind, title, ...more });
/** 19 December 2026 is a Saturday. */
const calendar = { term: "263", audience: "ug", events: [
  event("2026-10-27", "classes-begin", "Classes Begin"),
  event("2026-12-16", "holiday", "Holiday: Victory Day"),
  event("2026-12-20", "deadline", "Last date of 2nd Installment."),
  event("2026-12-24", "makeup", "Regular Tuesday Class (online)", { runs: "Tue", online: true }),
  event("2026-12-25", "holiday", "Holiday: Christmas Day", { tentative: true }),
  event("2027-01-02", "grades", "Last day of Grade Submission"),
  event("2027-01-09", "final", "Final Exam", { to: "2027-01-18", note: "Room list on the website." })
] };
const data = { courses, exams: cleanExams(), calendar };

test("print: seven days with their holidays, make-up days and deadlines", () => {
  const days = weekPage(data, "2026-12-19");
  assert.deepEqual(days.map(({ date }) => date.slice(8)), ["19", "20", "21", "22", "23", "24", "25"]);
  assert.deepEqual(days[0].items.map(({ code }) => code), ["MATH 1151", "CSE 3711"]);
  assert.deepEqual([days[1].notes, days[1].more], [["No classes"], ["Last date of 2nd Installment"]]);
  assert.deepEqual([days[2].isPlain, days[2].notes], [true, ["No classes"]]);
  assert.deepEqual([days[5].notes, days[5].items.map(({ code, online }) => [code, online])], [["Regular Tuesday classes, online"], [["CSE 3711", true]]]);
  assert.deepEqual(days[6].notes, ["No classes: Christmas Day (date may change)"]);
});

test("print: an ordinary Friday without anything is left out", () => {
  assert.equal(weekPage(data, "2026-11-10").length, 6);
});

test("print: exams stand in place of the classes of a week", () => {
  const exams = cleanExams({ term: "263", kind: "final", savedAt: 1, exams: [{ code: "CSE 3711", section: "E", date: "2027-01-09", start: 540, end: 660, room: "402" }] });
  const [saturday] = weekPage({ ...data, exams }, "2027-01-09");
  assert.deepEqual(saturday.items.map(({ code, exam, room }) => [code, exam, room]), [["CSE 3711", true, "402"]]);
  assert.deepEqual(saturday.notes, ["Final Exam"]);
});

test("print: the next seven days begin with the day itself, also on an empty Friday", () => {
  const days = weekPage(data, "2027-01-01");
  assert.deepEqual([days[0].date, days[0].isPlain, days.at(-1).date, days.length], ["2027-01-01", true, "2027-01-07", 7]);
  assert.deepEqual(days[1].items.map(({ code }) => code), ["MATH 1151", "CSE 3711"]);
  assert.deepEqual(weekPage(data, "2026-11-10").map(({ date }) => date.slice(8)), ["10", "11", "12", "14", "15", "16"]);
  assert.equal(weekRange("2027-01-01"), "1 Jan to 7 Jan 2027");
});

test("print: the dates of a week, also around New Year", () => {
  assert.equal(weekRange("2027-02-13"), "13 Feb to 19 Feb 2027");
  assert.equal(weekRange("2026-12-26"), "26 Dec 2026 to 1 Jan 2027");
});

test("print: the routine list groups class rows by day and uses standard days", () => {
  const page = routinePage(courses);
  assert.deepEqual(page.days.map(({ day }) => day), ["Sat", "Sun", "Mon", "Tue", "Wed"]);
  assert.deepEqual(page.days.flatMap(({ day, rows }) => rows.map(({ time, code }) => [day, time, code])), [
    ["Sat", "9:51 – 11:10 AM", "MATH 1151"], ["Sat", "1:51 – 3:10 PM", "CSE 3711"], ["Tue", "1:51 – 3:10 PM", "CSE 3711"]
  ]);
  assert.deepEqual([page.notes, page.without], [[], ["CSE 4889"]]);
  assert.equal(routinePage({ "CSE 4889": courses["CSE 4889"] }), null);
});

test("print: two classes at one time have separate list rows and are named as a clash", () => {
  const page = routinePage({ ...courses, "PHY 2105": cleanRecord({ section: "C", meetings: [meeting("Sat", 591, 670, "501")] }) });
  assert.deepEqual(page.days[0].rows.slice(0, 2).map(({ code }) => code), ["MATH 1151", "PHY 2105"]);
  assert.deepEqual(page.notes, ["Class clash: MATH 1151 and PHY 2105 on Sat."]);
});

const catalog = { "CSE 3711": { name: "Networks", examDay: "Day 2", examSlot: "T1" }, "MATH 1151": { name: "Calculus", examDay: "Day 2", examSlot: "T1" }, "CSE 3712": { name: "Networks Lab", examDay: "In-Class" } };
const codes = ["CSE 3712", "MATH 1151", "CSE 3711"];
const exam = (code, date, start, more = {}) => ({ code, section: "E", date, start, end: start + 120, room: "402", ...more });
const setsOf = (saved, now, mine = codes) => examSets({ saved: cleanExams({ term: "263", savedAt: 5, ...saved }), codes: mine, catalog, term: "263" }, now);
const names = ({ sets }) => Object.keys(sets).filter(name => sets[name]);
const december = new Date(2026, 11, 4, 9);
const january = new Date(2027, 0, 5, 9);

test("print exams: the exams on top in My exams are picked first", () => {
  const midterms = { kind: "midterm", exams: [exam("CSE 3711", "2026-12-05", 540)] };
  const finals = { kind: "final", exams: [exam("CSE 3711", "2027-01-09", 540)] };
  assert.deepEqual([setsOf(midterms, december).active, names(setsOf(midterms, december))], ["midterm", ["midterm", "tentative"]]);
  assert.equal(setsOf(midterms, january).active, "tentative", "the last midterm exam has ended");
  const both = setsOf({ ...finals, midterms: midterms.exams }, january);
  assert.deepEqual([both.active, names(both), both.sets.midterm.savedAt, both.sets.final.savedAt], ["final", ["midterm", "final", "tentative"], 0, 5]);
  assert.deepEqual([setsOf({ exams: midterms.exams }, december).active, names(setsOf({ exams: midterms.exams }, december))], ["exam", ["exam", "tentative"]], "the exam site did not say which");
});

test("print exams: without anything on top, a set that has exams is picked, and an empty one is null", () => {
  assert.deepEqual([setsOf({}, december).active, names(setsOf({}, december))], ["tentative", ["tentative"]]);
  assert.deepEqual([setsOf({}, december, []).active, names(setsOf({}, december, []))], ["tentative", []]);
  assert.equal(setsOf({ kind: "midterm", exams: [exam("CSE 3711", "2026-12-05", 540)] }, january, []).active, "midterm");
});

test("print exams: saved exams by day, with clashes, all days and the courses without one", () => {
  const { midterm } = setsOf({ kind: "midterm", exams: [exam("CSE 3711", "2026-12-05", 540), exam("PHY 2105", "2026-12-05", 600, { room: "", rooms: ["501 (1-9)"] }), exam("ACT 1021", "2026-12-02", 540)] }, december).sets;
  assert.deepEqual([midterm.count, midterm.dates, midterm.missing], [3, "2 Dec to 5 Dec 2026", "No exam saved for MATH 1151."]);
  assert.deepEqual(midterm.days.map(({ date, clashes, items }) => [date, clashes, items.map(({ code, room, rooms }) => [code, room, rooms])]), [
    ["2026-12-02", [], [["ACT 1021", "402", []]]], ["2026-12-05", ["Exam clash: CSE 3711 and PHY 2105"], [["CSE 3711", "402", []], ["PHY 2105", "", ["501 (1-9)"]]]]]);
});

test("print exams: tentative exams by day and slot, and those without one last", () => {
  const { tentative } = setsOf({}, december, [...codes, "ABC 1000"]).sets;
  assert.deepEqual(tentative.groups.map(({ title, items }) => [title, items.map(({ code, slot }) => code + " " + slot)]),
    [["Day 2", ["CSE 3711 Slot T1", "MATH 1151 Slot T1"]], ["No central exam", ["CSE 3712 "]], ["Not listed", ["ABC 1000 "]]]);
  assert.match(tentative.about, /not dates/);
  assert.deepEqual([tentative.count, tentative.groups.map(({ clashes }) => clashes)], [4, [["Exam clash: MATH 1151 and CSE 3711"], [], []]]);
});

test("print exams: titles and dates", () => {
  assert.deepEqual(["midterm", "final", "tentative", "exam"].map(examSheetTitle), ["Midterm exam routine", "Final exam routine", "Tentative exam routine", "Exam routine"]);
  assert.deepEqual([dateRange("2026-12-05", "2026-12-05"), dateRange("2026-12-30", "2027-01-02")], ["5 Dec 2026", "30 Dec 2026 to 2 Jan 2027"]);
});

test("print: the visual grid runs over full hours, with each class at its place", () => {
  const { minutes, hours, columns, without } = routineGrid(courses);
  assert.deepEqual([minutes, hours.map(({ label }) => label).join(" ")], [420, "9 AM 10 AM 11 AM 12 PM 1 PM 2 PM 3 PM 4 PM"]);
  assert.deepEqual([hours[0].top, hours.at(-1).top], [0, 100]);
  assert.deepEqual(columns.map(({ day, items }) => [day, items.map(({ code, place }) => code + " " + place)]), [["Sat", ["MATH 1151 ", "CSE 3711 Room 328"]], ["Sun", []], ["Mon", []], ["Tue", ["CSE 3711 Room 330"]], ["Wed", []]]);
  const [first] = columns[0].items;
  assert.deepEqual([first.top, first.height, first.left, first.width], [51 / 420 * 100, 79 / 420 * 100, 0, 100]);
  assert.deepEqual(without, ["CSE 4889"]);
  const lateWeek = { ...courses, "PHY 2105": cleanRecord({ meetings: [meeting("Thu", 600, 680), meeting("Fri", 600, 680)] }) };
  for (const days of [routineGrid(lateWeek).columns, routinePage(lateWeek).days]) {
    assert.equal(days.length, 7);
    assert.deepEqual(days.slice(-2).map(({ day }) => day), ["Thu", "Fri"]);
  }
  assert.equal(routineGrid({ "CSE 4889": courses["CSE 4889"] }), null);
});

test("print: two classes at one time stand side by side on the visual grid", () => {
  const { columns, notes } = routineGrid({ ...courses, "PHY 2105": cleanRecord({ section: "C", meetings: [meeting("Sat", 600, 670, "501")] }) });
  assert.deepEqual(columns[0].items.map(({ code, left, width }) => [code, left, width]), [["MATH 1151", 0, 50], ["PHY 2105", 50, 50], ["CSE 3711", 0, 100]]);
  assert.deepEqual(notes, ["Class clash: MATH 1151 and PHY 2105 on Sat."]);
});

test("print: a week on the visual grid keeps its notes, and one without classes has the usual hours", () => {
  const days = weekPage(data, "2026-12-19");
  const { columns } = gridPage(days);
  assert.deepEqual([columns.length, columns[6].items, columns[6].head, columns[1].head], [7, [], "Christmas Day", ""]);
  assert.ok(weekNotes(days).includes("Fri, 25 Dec: No classes: Christmas Day (date may change)."));
  assert.deepEqual(weekNotes(weekPage(data, "2027-01-11")), ["Mon, 11 Jan to Sun, 17 Jan: No classes: Final Exam."], "days in a row are one line");
  assert.deepEqual(gridPage([{ items: [] }]).minutes, 540);
});

test("print: the clashes of a day stand apart from its holiday or exam week", () => {
  const more = { ...courses, "PHY 2105": cleanRecord({ section: "C", meetings: [meeting("Tue", 840, 900, "501")] }) };
  const days = weekPage({ ...data, courses: more }, "2026-12-19");
  assert.deepEqual([days[3].notes, days[3].more.length], [[], 1]);
});

test("print: the calendar has all dates of the trimester by month, also the last day of grades", () => {
  const months = calendarPage(calendar);
  assert.deepEqual(months.map(({ month, events }) => [month, events.length]), [["October 2026", 1], ["December 2026", 4], ["January 2027", 2]]);
  assert.deepEqual(months[1].events[0], { dates: "16 Dec", weekdays: "Wed", title: "Victory Day", tag: "Holiday", tone: "success", note: "" });
  assert.equal(months[1].events[3].note, "The date may change.");
  assert.deepEqual(months[2].events[1], { dates: "9 – 18 Jan", weekdays: "Sat – Mon", title: "Final Exam", tag: "Exam", tone: "warning", note: "Room list on the website." });
  assert.deepEqual(calendarPage(null), []);
});

test("print: the days of an event fit narrow columns, also over the end of a month or a year", () => {
  assert.deepEqual(eventDays({ from: "2026-12-16" }), ["16 Dec", "Wed"]);
  assert.deepEqual(eventDays({ from: "2026-12-05", to: "2026-12-12" }), ["5 – 12 Dec", "Sat – Sat"]);
  assert.deepEqual(eventDays({ from: "2027-01-25", to: "2027-02-01" }), ["25 Jan – 1 Feb", "Mon – Mon"]);
  assert.deepEqual(eventDays({ from: "2026-12-30", to: "2027-01-02" }), ["30 Dec – 2 Jan", "Wed – Sat"]);
});

test("print: only the filled in details of the student are on the page", () => {
  assert.deepEqual(sheetLines({ studentId: "000 000 000", term: "Spring 2027" }), [["Student ID", "000 000 000"]]);
  assert.deepEqual(sheetLines(null), []);
});

test("print: the exam days stand side by side, with what the grid has no room for below", () => {
  const exam = (code, date, room, rooms = []) => ({ code, section: "E", date, start: 540, end: 660, room, rooms });
  const exams = cleanExams({ term: "263", kind: "final", savedAt: 1, exams: [exam("CSE 3711", "2027-01-09", "402"), exam("MATH 1151", "2027-01-12", "", ["Room 1: 0112 to 0113"])] });
  const { columns, notes, minutes } = examGrid(setsOf(exams, new Date(2027, 0, 2)).sets.final);
  assert.deepEqual([columns.map(({ title, items }) => [title, items.map(({ code, room }) => [code, room])]), minutes],
    [[["Sat, 9 Jan", [["CSE 3711", "402"]]], ["Tue, 12 Jan", [["MATH 1151", ""]]]], 120]);
  assert.deepEqual(notes, ["MATH 1151: find your room by your student ID: Room 1: 0112 to 0113."]);
});
