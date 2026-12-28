import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { decodeText, homeDates, homeDay, homeDays, homeFacts, homeFigures, homeLine, homeRows, homeTop, siteCard, siteSwitches, showsStart } from "../src/shared/home.js";
import { cleanAcademicRecord } from "../src/shared/record.js";

const sites = ["ucam.uiu.ac.bd", "elms.uiu.ac.bd", "docs.google.com"];

test("the website in the open tab: on, off, without access and as a part of a wider entry", () => {
  const card = change => { const { name, text, on, locked } = siteCard({ host: "ucam.uiu.ac.bd", status: "on", sites, ...change }); return [name, text, on, locked]; };
  assert.deepEqual(card(), ["ucam.uiu.ac.bd", "Course codes are decoded here", true, false]);
  assert.deepEqual(card({ host: "example.com", status: "off" }), ["example.com", "Off on this website", false, false]);
  assert.deepEqual(card({ status: "no-access" }), ["ucam.uiu.ac.bd", "No access. Switch it on to allow it.", false, false]);
  assert.deepEqual(card({ wider: "*.uiu.ac.bd" }).slice(2), [true, true]);
  assert.deepEqual(card({ wider: "*.uiu.ac.bd", status: "no-access" }).slice(2), [false, false], "the switch can still give access");
});

test("without a website, the card says where the extension works", () => {
  const text = list => siteCard({ host: "", status: "off", sites: list }).text;
  assert.equal(text(sites), "Works on UCAM, eLMS and Google Sheets");
  assert.equal(text([...sites, "example.com"]), "Works on 4 websites");
  assert.equal(text([]), "Your list of websites is empty");
  assert.equal(siteCard({ host: "", status: "off", sites }).title, "Websites");
});

test("the one line about the extension: access first, then what waits, then the news", () => {
  const all = { lost: ["ucam.uiu.ac.bd", "example.com"], waiting: "results", news: { kind: "calendar", text: "New dates" } };
  assert.deepEqual([homeLine(all).kind, homeLine(all).text], ["access", "Course codes are not decoded on UCAM and example.com"]);
  const waiting = homeLine({ ...all, lost: [] });
  assert.deepEqual([waiting.kind, waiting.text, waiting.view], ["waiting", "Your results from UCAM are not saved yet", "review-results"]);
  assert.equal(homeLine({ waiting: "plan" }).text, "Your plan from UCAM is not saved yet");
  assert.deepEqual([homeLine({ news: all.news }).button, homeLine({ news: all.news }).warning], ["See the dates", true]);
  assert.deepEqual([homeLine({ news: { kind: "announcement", text: "Hello" } }).button, homeLine({ news: { kind: "announcement", text: "Hello" } }).warning], ["", false]);
  assert.equal(homeLine({}), null);
});

test("the student at a glance", () => {
  const none = cleanExams();
  const courses = { "CSE 1111": cleanRecord({ section: "A", meetings: [{ day: "Tue", start: 510, end: 590, room: "305" }] }) };
  const results = { record: cleanAcademicRecord({ source: "ucam", degreeCredits: 138, attempts: [{ term: "262", code: "CSE 1110", credits: 1, grade: "A" }] }), states: {}, completed: 1 };
  const noResults = { record: cleanAcademicRecord(), states: {}, completed: 0 };
  const course = code => code === "CSE 1111" ? { name: "Structured Programming", credits: 3 } : {};
  const rows = (change = {}, now = new Date(2026, 11, 22, 8)) => homeRows({
    program: "B.Sc. in CSE", batch: "251", term: "263", data: { courses, exams: none, calendar: null }, results, course, ...change }, now)
    .map(({ view, title, text, place, when }) => [`${view}: ${title}`, text, place, when].filter(Boolean).join(" / "));
  assert.deepEqual(rows(), [
    "program: B.Sc. in CSE / Fall 2026, Batch 251",
    "today: Structured Programming / CSE 1111 · 3 credits · Next class / Room 305 / 8:30 AM",
    "results: 1 of 138 credits done / Results and progress"
  ]);
  assert.equal(rows({}, new Date(2026, 11, 22, 9))[1], "today: Structured Programming / CSE 1111 · 3 credits · Now / Room 305 / Until 9:50 AM");
  assert.equal(rows({}, new Date(2026, 11, 21, 9))[1], "today: Structured Programming / CSE 1111 · 3 credits · Next class / Room 305 / Tomorrow, 8:30 AM");
  assert.equal(rows({}, new Date(2026, 11, 23, 9))[1], "today: Structured Programming / CSE 1111 · 3 credits · Next class / Room 305 / Tue, 29 Dec, 8:30 AM");
  const exams = cleanExams({ term: "263", kind: "final", exams: [{ code: "CSE 1111", section: "A", date: "2027-01-26", start: 540, end: 660, room: "402", rooms: [] }] });
  assert.equal(rows({ data: { courses: {}, exams, calendar: null } })[1], "today: Structured Programming / CSE 1111 · 3 credits · Next exam / Room 402 / Tue, 26 Jan, 9:00 AM");
  assert.deepEqual(rows({ program: "", data: { courses: {}, exams: none, calendar: null }, results: noResults }), [
    "program: Choose your program / Your plan, results and dates follow it",
    "today: No classes saved / Save them from UCAM",
    "results: No results saved / Save them to see your progress"
  ]);
  assert.equal(rows({ data: { courses: { "CSE 1111": cleanRecord({ section: "A" }) }, exams: none, calendar: null } })[1], "today: 1 course / No class times yet");
});

test("Get started stands on Home until classes are saved or it is closed", () => {
  const shown = change => showsStart({ courses: {}, closed: false, ...change });
  assert.deepEqual([shown({}), shown({ closed: true }), shown({ courses: { "CSE 1111": {} } })], [true, false, false]);
});

/* Home in a browser tab and on a phone. 22 December 2026 is a Tuesday. */

const weekOf = (section, days, start, room) => cleanRecord({ section, meetings: days.map(day => ({ day, start, end: start + 79, room })) });
const trimester = { calendar: null, exams: cleanExams({ term: "263", kind: "final", exams: [{ code: "CSE 2215", section: "B", date: "2027-01-25", start: 540, end: 660, room: "402" }] }),
  courses: { "CSE 2215": weekOf("B", ["Sat", "Tue"], 510, "305"), "CSE 3313": weekOf("A", ["Sat", "Tue"], 671, "602"), "MATH 2205": weekOf("D", ["Sun", "Wed"], 591, "") } };
const names = { "CSE 2215": "Data Structure", "CSE 3313": "Computer Architecture" };
const course = code => ({ name: names[code], credits: 3 });
const dayAt = (time, change = {}) => homeDay({ data: { ...trimester, ...change }, course }, new Date("2026-12-22T" + time));
const listed = ({ rows }) => rows.map(({ day, time, name, line, place, past }) => [day, time, name, line, place, past].join(" | "));

test("Home: the next class on top, then the other classes and the next exam", () => {
  const day = dayAt("10:00");
  const { item, ...next } = day.next;
  assert.equal(item.code, "CSE 3313");
  assert.deepEqual(next, { label: "Next class", when: "Today, 11:11 AM", name: "Computer Architecture", line: "CSE 3313 · 3 credits · In 1 h 11 min", place: "Room 602", known: true });
  assert.deepEqual(day.texts, []);
  assert.deepEqual(listed(day), [
    "Today | 8:30 AM | Data Structure | CSE 2215 · 3 credits · Ended | Room 305 | true",
    "Tomorrow | 9:51 AM | MATH 2205 | MATH 2205 · 3 credits · Class | No room yet | false",
    "Sat, 26 Dec | 8:30 AM | Data Structure | CSE 2215 · 3 credits · Class | Room 305 | false",
    "Mon, 25 Jan | 9:00 AM | Data Structure | CSE 2215 · 3 credits · Final exam | Room 402 | false"
  ]);
});

test("Home: a running class, the evening, and a day of exams", () => {
  const { label, when, line } = dayAt("11:30").next;
  assert.deepEqual([label, when, line], ["Now", "Until 12:30 PM", "CSE 3313 · 3 credits · Since 11:11 AM"]);
  const evening = dayAt("20:00");
  assert.deepEqual([evening.next.when, evening.next.line, evening.next.known], ["Tomorrow, 9:51 AM", "MATH 2205 · 3 credits · First class of the day", false]);
  assert.equal(listed(evening).length, 4);
  assert.ok(!listed(evening)[2].startsWith("Tomorrow"), "the next class is not said twice");
  const exams = cleanExams({ term: "263", kind: "midterm", exams: ["2026-12-22", "2026-12-24", "2026-12-26"].map((date, index) => ({ code: "CSE 111" + index, date, start: 840, end: 960, room: "" })) });
  const during = dayAt("10:00", { courses: {}, exams });
  assert.deepEqual([during.next.label, during.next.line], ["Next exam", "CSE 1110 · 3 credits · In 4 h"]);
  assert.deepEqual(during.rows.map(({ line }) => line), ["CSE 1111 · 3 credits · Mid-term exam", "CSE 1112 · 3 credits · Mid-term exam"]);
  assert.equal(dayAt("20:00", { courses: {}, exams: { ...exams, exams: exams.exams.slice(2) } }).next.line, "CSE 1112 · 3 credits · In 4 days");
});

test("Home: past classes give way to the ones ahead, and holidays are said", () => {
  const full = { ...trimester.courses, "A 1000": weekOf("", ["Tue"], 480, "1"), "B 1000": weekOf("", ["Tue"], 480, "2"), "C 1000": weekOf("", ["Tue"], 480, "3") };
  assert.ok(dayAt("10:00", { courses: full }).rows.every(({ past }) => !past));
  assert.equal(dayAt("07:00", { courses: full }).texts[0], "A 1000 and B 1000 overlap");
  assert.deepEqual(dayAt("10:00", { courses: full }).texts, [], "what is over needs no warning");
  const holiday = dayAt("10:00", { calendar: { events: [{ kind: "classes-begin", title: "Classes begin", from: "2026-10-24" }, { kind: "holiday", title: "Victory Day", from: "2026-12-22" }, { kind: "final", title: "Final Exam", from: "2027-01-25", to: "2027-02-01" }] } });
  assert.equal(holiday.next.when, "Tomorrow, 9:51 AM");
  assert.match(holiday.texts.join(), /^Today: .*Victory Day/);
  const none = homeDay({ data: { courses: {}, exams: cleanExams(), calendar: null } }, new Date("2026-12-22T10:00"));
  assert.deepEqual(none, { next: null, texts: [], rows: [] });
});

test("Home: two facts below the list, and how codes are decoded", () => {
  const results = { record: cleanAcademicRecord({ source: "ucam", degreeCredits: 138, attempts: [{ term: "262", code: "CSE 1110", credits: 1, grade: "A" }] }), states: {}, completed: 1 };
  const facts = change => homeFacts({ results, planTerm: "271", ...change }, new Date("2026-12-22T10:00")).map(({ view, title, text }) => `${view}: ${title} / ${text}`);
  assert.deepEqual(facts({ program: "B.Sc. in CSE", planned: 4 }), ["results: 1 of 138 credits done / B.Sc. in CSE", "plan: 4 courses planned / Spring 2027"]);
  assert.deepEqual(facts({ results: { record: cleanAcademicRecord(), states: {}, completed: 0 } }), ["results: No results saved / Save them to see your progress", "plan: No courses planned / Spring 2027"]);
  assert.equal(decodeText({ mode: "highlight", sites }), "Highlight on 3 websites");
  assert.equal(decodeText({ mode: "inline", sites, lost: sites.slice(1) }), "Inline on 1 website");
  assert.equal(decodeText({ mode: "tooltip", sites: [] }), "Off on every website");
});

/* The top, the numbers and the days of a page about the student. */

const tuesday = [{ day: "Tue", start: 671, end: 750, room: "602" }];
const wideData = { courses: { "CSE 3313": cleanRecord({ section: "A", meetings: tuesday }) }, exams: cleanExams(), calendar: null };
const at = time => new Date("2026-12-22T" + time);

test("the coloured top names the class that runs or comes next", () => {
  const top = (time, data = wideData) => homeTop({ data, name: () => "Computer Architecture" }, at(time));
  assert.deepEqual(top("10:00"), { kicker: "Next class, in 1 h 11 min", title: "CSE 3313 in Room 602", text: "Computer Architecture, section A, today 11:11 AM to 12:30 PM" });
  assert.equal(top("11:00").kicker, "Next class, in 11 min");
  assert.equal(top("10:11").kicker, "Next class, in 1 h");
  assert.equal(top("11:11").kicker, "Now, until 12:30 PM");
  assert.equal(top("13:00").kicker, "Next class, in 7 days");
  const noRoom = { ...wideData, courses: { "CSE 3313": cleanRecord({ meetings: [{ ...tuesday[0], room: "" }] }) } };
  assert.equal(top("10:00", noRoom).title, "CSE 3313");
  assert.match(top("10:00", noRoom).text, /no room yet$/);
});

test("without a next class, the coloured top welcomes or says who the student is", () => {
  const none = { ...wideData, courses: {} };
  assert.equal(homeTop({ data: none, start: true }, at("10:00")).title, "Welcome to Course Decoder");
  assert.deepEqual(homeTop({ data: none, studies: "B.Sc. in CSE, Fall 2026" }, at("10:00")), { kicker: "", title: "UIU Course Code Decoder", text: "B.Sc. in CSE, Fall 2026" });
});

const exam = (code, date) => ({ code, date, start: 540, end: 660, room: "402" });
const withExams = (...exams) => ({ ...wideData, exams: cleanExams({ term: "263", kind: "final", savedAt: 1, exams }) });
const nothing = { record: cleanAcademicRecord(), states: {}, completed: 0, program: null };

test("the numbers of Home: only what there is something to say about", () => {
  const figures = (options, time = "10:00") => homeFigures({ data: wideData, results: nothing, ...options }, at(time)).map(({ value, text }) => `${value} ${text}`);
  assert.deepEqual(figures({}), []);
  assert.deepEqual(figures({ planned: 1, toCheck: 0 }), ["1 course planned for Spring 2027"]);
  assert.deepEqual(figures({ planned: 4, toCheck: 3 }), ["4 courses planned for Spring 2027, 3 to check"]);
  assert.deepEqual(figures({ offering: { term: "271", courses: ["CSE 1111", "CSE 1112"] } }), ["2 courses offered in Spring 2027"]);
  assert.deepEqual(figures({ offering: { term: "263", courses: ["CSE 1111"] } }), [], "an old list says nothing");
  assert.deepEqual(figures({ data: withExams(exam("CSE 2215", "2027-01-25")) }), ["34 days to your next exam, CSE 2215"]);
  assert.deepEqual(figures({ data: withExams(exam("CSE 2215", "2026-12-23"), exam("CSE 3313", "2026-12-25")) }), ["Tomorrow is your next exam, CSE 2215"]);
});

test("an exam that stands in the coloured top is not said twice", () => {
  const data = { ...withExams(exam("CSE 2215", "2026-12-23"), exam("CSE 3313", "2026-12-25")), courses: {} };
  assert.equal(homeTop({ data }, at("10:00")).title, "CSE 2215 in Room 402");
  assert.deepEqual(homeFigures({ data, results: nothing }, at("10:00")).map(({ value, text }) => `${value} ${text}`), ["3 days to your next exam, CSE 3313"]);
});

const events = [
  { kind: "classes-begin", title: "Classes begin", from: "2026-10-24" },
  { kind: "suspended", title: "Classes suspended", from: "2026-12-20", to: "2026-12-24" }, { kind: "deadline", title: "Last day to withdraw.", from: "2026-12-23" },
  { kind: "holiday", title: "Christmas Day", from: "2026-12-25" }, { kind: "final", title: "Final Exam", from: "2027-01-25", to: "2027-02-01" }, { kind: "holiday", title: "Break", from: "2027-02-04", to: "2027-02-06" }
];

test("UIU's dates in few words, and a deadline as a number", () => {
  assert.deepEqual(homeDates({ events }, at("10:00")).map(({ when }) => when), ["Until 24 Dec", "Tomorrow", "Fri, 25 Dec", "25 Jan to 1 Feb", "4 to 6 Feb"]);
  assert.deepEqual(homeDates(null), []);
  const [examWeek, deadline] = homeFigures({ data: { ...wideData, calendar: { events } }, results: nothing }, at("10:00"));
  assert.deepEqual([examWeek.value, examWeek.text], ["34 days", "to the Final Exam"]);
  assert.deepEqual(deadline, { value: "Tomorrow", text: "Last day to withdraw", warning: true });
});

test("the websites keep the three of UIU when they are off", () => {
  const rows = (...args) => siteSwitches(...args).rows.map(({ name, on, locked }) => [name, on, locked]);
  assert.deepEqual(rows({ sites: ["ucam.uiu.ac.bd"] }), [["UCAM", true, false], ["eLMS", false, false], ["Google Sheets", false, false]]);
  assert.deepEqual(rows({ sites, lost: ["elms.uiu.ac.bd"] })[1], ["eLMS", false, false]);
  assert.deepEqual(rows({ sites: ["*.uiu.ac.bd"] })[0], ["UCAM", true, true], "a wider entry is changed in the list");
  assert.equal(siteSwitches({ sites: [...sites, "a.com", "b.com", "c.com"] }).more, 1);
});

test("a phone shows the days up to the first one with classes", () => {
  const days = homeDays(wideData, at("10:00"));
  const short = homeDays(wideData, at("10:00"), true);
  assert.ok(short.length <= days.length);
  assert.deepEqual(short, days.slice(0, short.length));
  assert.equal(short.findIndex(({ items }) => items.length), short.length - 1, "nothing stands below the first day with classes");
  const none = { ...wideData, courses: {} };
  assert.equal(homeDays(none, at("10:00"), true).length, 1, "without classes only the first day");
});
