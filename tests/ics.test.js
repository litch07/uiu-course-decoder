import assert from "node:assert/strict";
import test from "node:test";
import { calendarFileName, calendarParts, classEvents, dateEvents, examEvents, examFileName } from "../src/shared/calendar-events.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { buildIcs } from "../src/shared/ics.js";
import { fallCalendar } from "./helpers.js";

const fall = fallCalendar();
const courses = {
  "CSE 3421": cleanRecord({ section: "B", meetings: [{ day: "Sun", start: 510, end: 590, room: "501" }, { day: "Wed", start: 510, end: 590, room: "501" }] })
};
const now = new Date(Date.UTC(2026, 11, 1, 6, 30));
const unfold = text => text.replace(/\r\n /g, "").split("\r\n");

test("ics: timed events use Dhaka time and carry reminders", () => {
  const lines = unfold(buildIcs("UIU", [{ id: "a", title: "One, two; three\\", date: "2026-12-05", start: 870, end: 990, place: "Room 403", note: "Line 1\nLine 2", remind: [1440, 120] }], now));
  for (const line of ["UID:a@uiu-course-decoder", "DTSTAMP:20261201T063000Z", "DTSTART;TZID=Asia/Dhaka:20261205T143000", "DTEND;TZID=Asia/Dhaka:20261205T163000",
    "SUMMARY:One\\, two\\; three\\\\", "LOCATION:Room 403", "DESCRIPTION:Line 1\\nLine 2", "TRIGGER:-PT1440M", "TRIGGER:-PT120M", "TZID:Asia/Dhaka"]) {
    assert.ok(lines.includes(line), line);
  }
  assert.equal(lines.filter(line => line.startsWith("BEGIN:")).length, lines.filter(line => line.startsWith("END:")).length);
});

test("ics: all-day events end on the day after the last one", () => {
  const lines = unfold(buildIcs("UIU", [{ id: "a", title: "Exams", date: "2026-12-05", until: "2026-12-31" }], now));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20261205") && lines.includes("DTEND;VALUE=DATE:20270101"));
});

test("ics: long lines are folded to 75 bytes without breaking a character", () => {
  const title = "পরীক্ষা – ".repeat(20);
  const text = buildIcs("UIU", [{ id: "a", title, date: "2026-12-05" }], now);
  assert.ok(text.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
  assert.ok(unfold(text).includes("SUMMARY:" + title));
  assert.ok(!text.includes("�"));
});

test("calendar file: one event for each class, with holidays left out and make-up days added", () => {
  const events = classEvents(courses, fall, () => "Software Engineering", "2026-11-20");
  const on = date => events.filter(event => event.date === date);
  assert.deepEqual(on("2026-11-22")[0], { id: "class-263-cse-3421-2026-11-22", title: "CSE 3421 Software Engineering", date: "2026-11-22",
    start: 510, end: 590, place: "Room 501", note: "Section B" });
  assert.equal(on("2026-11-26")[0].place, "Online", "Thursday runs Sunday's classes");
  assert.equal(on("2026-12-16").length, 0, "Victory Day");
  assert.equal(on("2026-12-17")[0].place, "Online");
  assert.ok(events.every(({ date }) => date >= "2026-11-20" && date < "2027-01-25" && !(date >= "2026-12-05" && date <= "2026-12-12")));
  assert.deepEqual(classEvents(courses, fall, () => "", "2026-01-01")[0].date, "2026-10-28", "the first class after classes begin");
  assert.deepEqual(classEvents(courses, null, () => ""), []);
});

test("calendar file: exams have the room and reminders", () => {
  const exams = cleanExams({ term: "263", kind: "midterm", exams: [
    { code: "CSE 4889", section: "H", title: "MACHINE LEARNING", date: "2026-12-05", start: 870, end: 990, room: "403" },
    { code: "PHY 1101", section: "D", date: "2026-12-09", start: 690, end: 810, rooms: ["501 (1-2)", "502 (3-4)"] }] });
  const [first, second] = examEvents(exams, code => code === "CSE 4889" ? "Machine Learning" : "");
  assert.deepEqual(first, { id: "exam-263-midterm-cse-4889", title: "Midterm: Machine Learning (CSE 4889, sec H)", date: "2026-12-05",
    start: 870, end: 990, place: "Room 403", note: "", remind: [1440, 120] });
  assert.equal(second.title, "Midterm: PHY 1101 (sec D)");
  assert.equal(second.note, "Find your room by your student ID: 501 (1-2); 502 (3-4)");
  assert.equal(examEvents(exams, () => "", "2026-12-06").length, 1);
});

test("calendar file: academic dates leave out what teachers do and what is over", () => {
  const events = dateEvents(fall, "2026-12-13");
  assert.ok(!events.some(({ title }) => /grade submission/i.test(title)));
  assert.ok(events.every(({ date, until }) => (until ?? date) >= "2026-12-13"));
  const final = events.find(({ title }) => title === "Final exam");
  assert.deepEqual([final.date, final.until, final.remind], ["2027-01-25", "2027-02-01", [21060, 9540]]);
  assert.equal(new Set(events.map(({ id }) => id)).size, events.length);
  assert.deepEqual(dateEvents(null), []);
});

test("calendar file: names", () => {
  assert.deepEqual([calendarFileName("263"), examFileName("263", "midterm"), examFileName("263"), calendarFileName("")],
    ["uiu-events-fall-2026.ics", "uiu-exams-midterm-fall-2026.ics", "uiu-exams-fall-2026.ics", "uiu-events.ics"]);
});

test("the parts of a calendar file say what they hold, or why they are empty", () => {
  const now = new Date(2026, 11, 22, 10);
  const courses = { "CSE 1111": cleanRecord({ section: "A", meetings: [{ day: "Sat", start: 510, end: 590, room: "305" }] }) };
  const one = (code, room) => ({ code, section: "A", date: "2027-01-26", start: 540, end: 660, room, rooms: [] });
  const about = (data, program = "BSCSE-current") => calendarParts({ courses: {}, exams: cleanExams(null), calendar: null, ...data }, program, () => "", now);
  const exams = list => about({ exams: cleanExams({ term: "263", kind: "final", exams: list }) })[1].about;

  const full = about({ courses, calendar: fallCalendar(), exams: cleanExams({ term: "263", kind: "final", exams: [one("CSE 1111", "402")] }) });
  assert.deepEqual(full.map(({ title }) => title), ["Classes", "Final exams", "Holidays and deadlines"]);
  assert.match(full[0].about, /^\d+ classes, without the holidays$/);
  assert.match(full[2].about, /^\d+ dates, with reminders/);
  assert.ok(full.every(({ events }) => events.length));

  assert.match(exams([one("CSE 1111", "402")]), /^1 exam with your room\./);
  assert.match(exams([one("CSE 1111", "402"), one("CSE 2222", "")]), /^2 exams, 1 with your room\./);
  assert.match(exams([one("CSE 1111", "1"), one("CSE 2222", "2")]), /^2 exams, all with your room\./);
  assert.match(exams([one("CSE 1111", "")]), /^1 exam, without rooms\./);

  const none = about({});
  assert.deepEqual(none.map(({ events }) => events.length), [0, 0, 0]);
  assert.deepEqual(none.slice(0, 2).map(part => part.about), ["Save your classes first.", "Save your exams from the exam site first."]);
  assert.match(none[2].about, /not here yet/);
  assert.equal(about({ courses })[0].events.length, 0, "no classes without UIU's calendar, because holidays would be missing");
});
