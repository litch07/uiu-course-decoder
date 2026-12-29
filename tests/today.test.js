import assert from "node:assert/strict";
import test from "node:test";
import { checkCalendar } from "../src/shared/academic-calendar.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { aheadOf, examCard, restOfDay, todayCard, todayLine } from "../src/shared/today.js";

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
  { from: "2027-01-25", to: "2027-02-01", kind: "final", title: "Final Exam" }
] });
const exam = (code, date, start = 540, end = 660) => ({ code, section: "A", date, start, end, room: "402", rooms: [] });
const finals = cleanExams({ term: "263", kind: "final", exams: [exam("CSE 1111", "2027-01-26"), exam("CSE 2222", "2027-01-30")] });
const none = cleanExams();
const data = { courses, exams: finals, calendar };
/** 22 December 2026 is a Tuesday. */
const at = (day, hour, minute = 0, month = 12) => new Date(month === 12 ? 2026 : 2027, month - 1, day, hour, minute);

test("the day: today while something is left, then the next day with classes", () => {
  const card = (now, change = {}) => {
    const { title, texts, items } = todayCard({ ...data, ...change }, now);
    return [title, texts, items.map(({ code, next }) => code + (next && " " + next))];
  };
  assert.deepEqual(card(at(22, 10)), ["Classes", [], ["CSE 1111", "CSE 2222 Next"]]);
  assert.deepEqual(card(at(22, 20)), ["Classes tomorrow", ["No more classes today"], ["CSE 2222 Next"]]);
  assert.deepEqual(card(at(24, 9)), ["Classes on Sat, 26 Dec", ["No classes today"], ["CSE 1111 Next"]]);
  assert.deepEqual(card(at(16, 9)), ["Classes tomorrow", ["No classes: Victory Day", "Regular Wednesday classes, online"], ["CSE 2222 Next"]]);
  assert.deepEqual(card(at(17, 9)), ["Classes", ["Regular Wednesday classes, online"], ["CSE 2222 Next"]]);
  assert.deepEqual(card(at(25, 9, 0, 1)), ["Exam tomorrow", ["No classes: Final exam", "Final exam"], ["CSE 1111 Next"]]);
  assert.deepEqual(card(at(26, 9, 30, 1)), ["Exam", ["Final exam"], ["CSE 1111 Now"]]);
  assert.deepEqual(card(at(26, 12, 0, 1)), ["Exam on Sat, 30 Jan", ["No more exams today", "Final exam"], ["CSE 2222 Next"]]);
  assert.deepEqual(card(at(22, 9), { courses: {}, exams: none }), ["Classes", ["No exams today"], []]);
});

test("the rest of the day leaves out the class that is said on top", () => {
  const rest = now => {
    const { title, items, none } = restOfDay(todayCard(data, now), now);
    return [title, items.map(({ code }) => code), none];
  };
  assert.deepEqual(rest(at(22, 9)), ["Also today", ["CSE 2222"], "Nothing else today."]);
  assert.deepEqual(rest(at(22, 10, 30)), ["Also today", ["CSE 1111"], "Nothing else today."]);
  assert.deepEqual(rest(at(22, 20)), ["Also tomorrow", [], "Nothing else tomorrow."]);
  assert.deepEqual(rest(at(24, 9)), ["Also on Sat, 26 Dec", [], "Nothing else on Sat, 26 Dec."]);
});

test("the next exam is one the day does not show already, or the exam week without saved exams", () => {
  const card = (now, change = {}) => {
    const all = { ...data, ...change };
    const found = examCard(all, todayCard(all, now), now);
    return found && [found.title, found.when, found.item?.code ?? found.name];
  };
  assert.deepEqual(card(at(22, 10)), ["Next exam, in 35 days", "Tue, 26 Jan", "CSE 1111"]);
  assert.deepEqual(card(at(25, 9, 0, 1)), ["Next exam, in 5 days", "Sat, 30 Jan", "CSE 2222"], "tomorrow's exam is above it");
  assert.equal(card(at(30, 9, 30, 1)), null);
  assert.deepEqual(card(at(22, 10), { exams: none }), ["Next exams, in 34 days", "From Mon, 25 Jan", "Final exam"]);
  assert.deepEqual(card(at(27, 10, 0, 1), { exams: none }), ["Exam week", "Since Mon, 25 Jan", "Final exam"]);
  assert.equal(card(at(22, 10), { exams: none, calendar: null }), null);
});

test("the one line: the most urgent thing first, and never what was closed", () => {
  const all = { data: { ...data, exams: none }, term: "263", offered: "271" };
  const line = (change = {}, now = at(22, 10)) => todayLine({ ...all, ...change }, now);
  const first = line();
  assert.deepEqual([first.text, first.view, first.warning], ["Last Day of Course Withdrawal is tomorrow", "dates", true]);
  const second = line({ closed: [first.id] });
  assert.deepEqual([second.text, second.warning], ["Last date of 2nd Installment is on Thu, 24 Dec, then a fine of Tk 500", false]);
  const third = line({ closed: [first.id, second.id] });
  assert.deepEqual([third.text, third.view], ["Spring 2027 course offering is published", "plan"]);
  assert.equal(line({ closed: [first.id, second.id, third.id] }), null);
});

test("the one line: missing class times, rooms and exam dates", () => {
  const line = (change = {}, now = at(28, 10)) => todayLine({ data, term: "263", ...change }, now)?.text ?? "";
  const only = (code, ...meetings) => ({ [code]: cleanRecord({ section: "A", meetings }) });
  assert.equal(line(), "");
  assert.equal(line({ data: { ...data, courses: only("CSE 1111", { room: "305" }) } }), "1 course has no class time");
  assert.equal(line({ data: { ...data, courses: only("CSE 1111", meeting("Sat", 510, 590)) } }), "Your classes have no rooms yet");
  const unsaved = { data: { ...data, exams: none } };
  assert.equal(line(unsaved, at(10, 10, 0, 1)), "", "15 days before is too early");
  assert.equal(line(unsaved, at(11, 10, 0, 1)), "Final exam starts on Mon, 25 Jan");
  assert.equal(line(unsaved, at(24, 10, 0, 1)), "Final exam starts tomorrow");
  assert.equal(line(unsaved, at(26, 10, 0, 1)), "Final exam: your exam routine is not saved");
  assert.equal(line({}, at(11, 10, 0, 1)), "", "they are saved");
});

test("the one line: the next plan, and nothing before the first classes are saved", () => {
  const line = change => todayLine({ data: { ...data, calendar: null }, term: "263", offered: "271", ...change }, at(22, 10));
  assert.equal(line({}).button, "Plan courses");
  assert.equal(line({ planned: true }), null);
  assert.equal(line({ term: "271" }), null, "already registered");
  assert.equal(line({ offered: "263" }), null, "an old list");
  assert.equal(line({ offered: "" }), null);
  assert.equal(todayLine({ data: { courses: {}, exams: none, calendar }, offered: "271" }, at(22, 10)), null);
});

test("a wide tab also has the days after the one shown, and the next dates", () => {
  const ahead = now => {
    const { days, dates } = aheadOf(data, todayCard(data, now), now);
    return [days.map(({ title }) => title), dates.map(({ from }) => from)];
  };
  assert.deepEqual(ahead(at(22, 10)), [["Tomorrow", "Thursday", "Saturday", "Tuesday"], ["2026-12-23", "2026-12-24", "2027-01-25"]]);
  assert.equal(ahead(at(22, 20))[0].includes("Tomorrow"), false, "tomorrow is the day shown already");
  assert.deepEqual(aheadOf({ ...data, calendar: null }, todayCard(data, at(22, 10)), at(22, 10)).dates, []);
});
