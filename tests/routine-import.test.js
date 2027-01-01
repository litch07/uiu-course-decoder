import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord, cleanRecords, realSection, SECTION_SUFFIX, sectionFromSuffix, splitSection } from "../src/shared/course-records.js";
import { pdfLines } from "../src/shared/pdf-text.js";
import { parseRegistration } from "../src/shared/registration-pdf.js";
import { cleanRoutine, mergeRoutine, parseRoutine } from "../src/shared/routine-import.js";
import { cleanCapture, isUcam, isUcamHome } from "../src/shared/ucam-page.js";
import { fixture, registrationPdf, testService } from "./helpers.js";

const readPdf = async options => parseRegistration(await pdfLines(registrationPdf(options)));
const at = (day, start, end, room = "") => ({ day, start, end, room });

test("a section can be a letter, a number or a project group", () => {
  assert.deepEqual(splitSection("262-070-J"), { section: "J", group: "262-070" });
  assert.deepEqual(splitSection(" b2 "), { section: "B2", group: "" });
  assert.deepEqual(splitSection("??"), { section: "", group: "" });
});

test("the brackets after a code on a page name the section, also of a project course", () => {
  const after = text => { const [suffix] = text.match(SECTION_SUFFIX) ?? []; return [suffix, sectionFromSuffix(suffix)]; };
  assert.deepEqual(after(" (263-101-B)"), [" (263-101-B)", "B"]);
  assert.deepEqual(after(" (e) 08:30"), [" (e)", "E"]);
  assert.deepEqual(after(" (Lab)"), [" (Lab)", undefined]);
  assert.deepEqual([" (Networks)", " - (A)", " (A-F)", ""].map(text => after(text)[0]), [undefined, undefined, undefined, undefined]);
  // The registration PDF prints "X" for a project course, which is not its section.
  assert.equal(realSection(cleanRecord({ section: "X" })), "");
  assert.equal(realSection(cleanRecord({ section: "X", group: "263-101" })), "X");
  assert.equal(realSection(cleanRecord({ section: "X", meetings: [{ day: "Sat", start: 510, end: 590 }] })), "X");
  assert.equal(realSection(undefined), "");
});

test("UCAM's class schedule text gives sections, groups and class times", () => {
  const { term, courses } = parseRoutine(fixture("ucam-paste.txt"));
  assert.equal(term, "");
  assert.deepEqual(courses.map(course => [course.code, course.section, course.group, course.meetings.length]),
    [["CSE 4000A", "B", "263-101", 0], ["CSE 1111", "A", "", 3], ["MATH 1151", "C", "", 2], ["CSE 1112", "A", "", 1]]);
  assert.deepEqual(courses[1].meetings.map(meeting => meeting.day), ["Sat", "Tue", "Wed"]);
  assert.deepEqual(courses[3].meetings, [at("Sun", 840, 990)]);
});

test("a paste with other line breaks reads the same", () => {
  const lines = fixture("ucam-paste.txt");
  assert.deepEqual(parseRoutine(lines.replace(/[\t\r\n]+/g, "\n")), parseRoutine(lines));
  assert.deepEqual(parseRoutine(lines.replace(/[\t\r\n]+/g, "  ")), parseRoutine(lines));
});

test("the page's term and titles are used", () => {
  const routine = parseRoutine(fixture("ucam-paste.txt"), { term: "263 - Fall 2026 (Trimester)", titles: { "CSE 1111": "Structured Programming Language" } });
  assert.equal(routine.term, "263");
  assert.equal(routine.courses[1].title, "Structured Programming Language");
});

test("a section can be a number in a paste and in the PDF's text", () => {
  const [schedule] = parseRoutine("Sat\nCSE 1111 (12)\n08:30 AM - 09:50 AM").courses;
  assert.deepEqual([schedule.section, schedule.meetings], ["12", [at("Sat", 510, 590)]]);
  const { courses } = parseRoutine("CSE 1111 Structured Programming Language 3.00 2 Sat 08:30:AM - 09:50:AM 305 10,500\nCSE 4000A Design Project I 2.00 X 7,000");
  assert.deepEqual(courses.map(({ code, section, credits, meetings }) => [code, section, credits, meetings]),
    [["CSE 1111", "2", 3, [at("Sat", 510, 590, "305")]], ["CSE 4000A", "X", 2, []]]);
});

test("text without a routine gives nothing", () => {
  assert.equal(parseRoutine(""), null);
  assert.equal(parseRoutine("Hello, my courses are fun"), null);
});

test("the registration PDF gives courses, class times and rooms, and no money", async () => {
  const { term, courses } = await readPdf();
  assert.equal(term, "263");
  assert.deepEqual(courses, [
    { code: "CSE 1111", title: "Structured Programming Language", section: "A", group: "", credits: 3,
      meetings: [at("Sat", 510, 590, "305"), at("Tue", 510, 590, "305"), at("Wed", 510, 590, "0410 (Lab)")] },
    { code: "MATH 1151", title: "Fundamental Calculus", section: "C", group: "", credits: 3,
      meetings: [at("Sat", 671, 750, "602"), at("Tue", 671, 750, "602")] },
    { code: "CSE 4000A", title: "Final Year Design Project I", section: "X", group: "", credits: 2, meetings: [] }
  ]);
});

test("the registration PDF still reads after its columns move", async () => {
  const moved = await readPdf({ columns: { room: 290, section: 250, credits: 226, day: 330, time: 420, code: 17, head: 70, title: 120 } });
  const { courses } = await readPdf();
  assert.deepEqual(moved.courses, courses);
});

test("files without the table are refused", async () => {
  assert.deepEqual(await pdfLines(new TextEncoder().encode("not a pdf")), []);
  assert.equal(parseRegistration([]), null);
  assert.equal(await readPdf({ rows: [] }), null);
  const broken = registrationPdf();
  broken.fill(7, 700, 760);
  assert.equal(parseRegistration(await pdfLines(broken)), null);
});

test("text copied from the PDF reads the same as the PDF", async () => {
  const text = `Registration of Fall 2026
Head CourseID Course Title Cr. Sec. Day Time Room Amount Discount
Tuition Fee CSE 1111 Structured Programming Language 3.00 A Sat 08:30:AM - 09:50:AM 305 10,500
Tue 08:30:AM - 09:50:AM 305
Wed 08:30:AM - 09:50:AM 0410 (Lab)
Tuition Fee MATH 1151 Fundamental Calculus 3.00 C Sat 11:11:AM - 12:30:PM 602 10,500 -5,250
Tue 11:11:AM - 12:30:PM 602
Tuition Fee CSE 4000A Final Year Design Project I 2.00 X 7,000
Trimester Fee/
Semester Fee 6,500`;
  assert.deepEqual(parseRoutine(text), await readPdf());
  assert.deepEqual(parseRoutine(text.replace(/[ \n]+(?=Tue|Wed|Tuition|Sat|\d{3} |\d\.|0410)/g, "\n")).courses.map(course => course.meetings.length), [3, 2, 0]);
});

const ucam = () => parseRoutine(fixture("ucam-paste.txt"), { term: "263" });
const merge = (stored, routine, options) => mergeRoutine(stored, routine, { source: "paste", now: 5, ...options });

test("the PDF adds rooms to what UCAM gave and keeps the project group", async () => {
  const first = merge({}, ucam(), { source: "ucam" });
  assert.deepEqual(first.courses.map(course => course.status), ["new", "new", "new", "new"]);
  const { records, courses, missing, replaces } = merge(first.records, await readPdf(), { source: "pdf" });
  assert.equal(replaces, "");
  assert.deepEqual(missing, ["CSE 1112"]);
  assert.deepEqual(records.order, first.records.order);
  assert.deepEqual(records.sources, ["ucam", "pdf"]);
  assert.deepEqual([records.courses["CSE 1112"].source, records.courses["CSE 1111"].source], ["ucam", "pdf"]);
  assert.deepEqual([records.courses["CSE 4000A"].section, records.courses["CSE 4000A"].group], ["B", "263-101"]);
  assert.deepEqual(records.courses["CSE 1111"].meetings.map(meeting => meeting.room), ["305", "305", "0410 (Lab)"]);
  assert.deepEqual(courses.find(course => course.code === "CSE 1111").changes, ["rooms"]);
  assert.equal(records.courses["CSE 1111"].credits, 3);
  // Loading UCAM again keeps the rooms and changes nothing.
  assert.deepEqual(merge(records, ucam()).courses.map(course => course.status), ["same", "same", "same", "same"]);
});

test("typed details stay for the same section and go with another one", () => {
  const stored = cleanRecords(merge({}, ucam()).records);
  stored.courses["CSE 1111"] = { ...stored.courses["CSE 1111"], faculty: "ABC", note: "Bring laptop",
    meetings: stored.courses["CSE 1111"].meetings.map(meeting => ({ ...meeting, room: "701" })) };
  const again = merge(stored, ucam()).records.courses["CSE 1111"];
  assert.deepEqual([again.faculty, again.note, again.meetings[2].room], ["ABC", "Bring laptop", "701"]);

  const routine = ucam();
  routine.courses[1].section = "D";
  const moved = merge(stored, routine);
  assert.deepEqual(moved.courses[1].changes, ["Section A to D", "rooms"]);
  assert.deepEqual([moved.records.courses["CSE 1111"].faculty, moved.records.courses["CSE 1111"].meetings[0].room], ["", ""]);
});

test("a room saved without a day, as in version 2, goes to every class", () => {
  const stored = { order: ["CSE 1111"], courses: { "CSE 1111": { section: "A", meetings: [{ room: "305" }] } } };
  assert.deepEqual(merge(stored, ucam()).records.courses["CSE 1111"].meetings.map(meeting => meeting.room), ["305", "305", "305"]);
});

/** UCAM's routine after one class of CSE 1111 (Sat, Tue, Wed at 8:30) was changed. */
const changed = (index, change) => {
  const routine = ucam();
  Object.assign(routine.courses[1].meetings[index], change);
  return routine;
};
const withRooms = (...rooms) => {
  const stored = cleanRecords(merge({}, ucam()).records);
  stored.courses["CSE 1111"].meetings.forEach((meeting, index) => { meeting.room = rooms[index]; });
  return stored;
};
const roomsAfter = (stored, routine) => {
  const { records, courses } = merge(stored, routine);
  return [records.courses["CSE 1111"].meetings.map(({ day, room }) => day + " " + room), courses.find(course => course.code === "CSE 1111").lostRooms];
};

test("a class that moves to another time or day loses its old room, and the review can name it", () => {
  const same = withRooms("305", "305", "305");
  assert.deepEqual(roomsAfter(same, ucam()), [["Sat 305", "Tue 305", "Wed 305"], []]);
  assert.deepEqual(roomsAfter(same, changed(0, { start: 610, end: 690 })), [["Sat ", "Tue 305", "Wed 305"], ["305"]]);
  assert.deepEqual(roomsAfter(same, changed(0, { day: "Sun" })), [["Sun ", "Tue 305", "Wed 305"], ["305"]]);
  assert.deepEqual(roomsAfter(withRooms("305", "306", "0410 (Lab)"), changed(2, { start: 610, end: 690 })), [["Sat 305", "Tue 306", "Wed "], ["0410 (Lab)"]]);
  assert.deepEqual(roomsAfter(same, changed(0, { start: 610, end: 690, room: "402" })), [["Sat 402", "Tue 305", "Wed 305"], []], "the PDF has the new room");
  assert.deepEqual(roomsAfter(same, changed(0, { end: 600 })), [["Sat 305", "Tue 305", "Wed 305"], []], "it only ends later");
});

test("a class that ends for good, or never had a room, is not a lost room", () => {
  const routine = ucam();
  routine.courses[1].meetings.pop();
  assert.deepEqual(roomsAfter(withRooms("305", "", "305"), routine), [["Sat 305", "Tue "], []]);
  assert.deepEqual(roomsAfter(withRooms("", "305", "305"), changed(0, { start: 610, end: 690 })), [["Sat ", "Tue 305", "Wed 305"], []]);
});

test("another section names the old rooms, and a room typed for a day without a time goes to that day", () => {
  const routine = ucam();
  routine.courses[1].section = "D";
  assert.deepEqual(roomsAfter(withRooms("305", "305", "0410 (Lab)"), routine)[1], ["305", "0410 (Lab)"]);
  const typed = { order: ["CSE 1111"], courses: { "CSE 1111": { section: "A", meetings: [{ day: "Tue", room: "701" }] } } };
  assert.deepEqual(roomsAfter(typed, ucam()), [["Sat ", "Tue 701", "Wed "], []]);
});

test("missing courses stay or go as the student chooses, and another term replaces the list", () => {
  const stored = { term: "263", order: ["ENG 1011", "CSE 1111"], courses: {} };
  assert.deepEqual(merge(stored, ucam()).records.order, ["ENG 1011", "CSE 1111", "CSE 4000A", "MATH 1151", "CSE 1112"]);
  assert.equal(merge(stored, ucam(), { removeMissing: true }).records.order.includes("ENG 1011"), false);
  const next = merge(stored, { ...ucam(), term: "271" });
  assert.equal(next.replaces, "263");
  assert.deepEqual(next.records.sources, ["paste"]);
  assert.equal(next.records.order.includes("ENG 1011"), false);
});

test("a routine from a message is cleaned", () => {
  assert.deepEqual(cleanRoutine({ term: "9999", courses: [{ code: "bad" }, { code: "cse1111", section: "a", meetings: [{ day: "Sat", start: 510, end: 590 }], fee: 5 }] }),
    { term: "", courses: [{ code: "CSE 1111", title: "", section: "A", group: "", credits: null, meetings: [at("Sat", 510, 590)] }] });
  assert.deepEqual(cleanRoutine(null), { term: "", courses: [] });
});

test("the background worker imports a routine and can put the old list back", async () => {
  const { send, state } = testService({ courseRecords: { term: "263", order: ["ENG 1011"], courses: { "ENG 1011": { section: "B" } } } });
  const routine = { ...ucam(), term: "271" };
  assert.equal((await send({ type: "IMPORT_ROUTINE", routine, source: "elsewhere" })).ok, false);
  assert.equal((await send({ type: "IMPORT_ROUTINE", routine: { courses: [] }, source: "pdf" })).ok, false);
  const { ok, undo } = await send({ type: "IMPORT_ROUTINE", routine, source: "ucam" });
  assert.equal(ok, true);
  assert.deepEqual([state.courseRecords.term, state.courseRecords.importedAt, state.courseRecords.order.length], ["271", 1000, 4]);
  await send({ type: "UNDO_SAVE", id: undo });
  assert.deepEqual([state.courseRecords.term, state.courseRecords.order], ["263", ["ENG 1011"]]);
});

test("a schedule captured on UCAM waits for the review", async () => {
  const { send, state } = testService();
  const capture = { status: "ok", term: "263", text: fixture("ucam-paste.txt"), titles: { "CSE 1111": "Structured Programming Language", "CSE 1112": 5 } };
  assert.equal((await send({ type: "SAVE_CAPTURE", capture: { text: "nothing here" } })).ok, false);
  assert.equal((await send({ type: "SAVE_CAPTURE", capture })).ok, true);
  assert.deepEqual(state.pendingImport, { term: "263", text: capture.text, titles: { "CSE 1111": "Structured Programming Language" } });
  assert.equal(cleanCapture({ text: "x".repeat(30_000) }), null);
});

test("UCAM's home page is recognized by its address", () => {
  assert.equal(isUcamHome("https://ucam.uiu.ac.bd/Student/StudentHome.aspx?mmi=1"), true);
  assert.equal(isUcamHome("https://ucam.uiu.ac.bd/Student/StudentCourseHistory.aspx"), false);
  assert.equal(isUcam("https://ucam.uiu.ac.bd.example.com/"), false);
  assert.equal(isUcam(undefined), false);
});
