import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord, cleanRecords, meetingGroups, normalizeSection, recordLabel, removalFacts, courseSource, sourcesText } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { testService } from "./helpers.js";

const day = { day: "Sat", start: 510, end: 590, room: "328" };
const record = { section: "A2", meetings: [day] };
const myCourses = courses => {
  const { send, state, writes } = testService({ courseRecords: { term: "263", order: Object.keys(courses), courses } });
  return { send, writes, records: () => state.courseRecords };
};

test("cleans stored records and drops values that make no sense", () => {
  assert.deepEqual(cleanRecord({
    section: " b2 ", group: "263-101", credits: "3", faculty: " A \n B ", note: 5,
    meetings: [day, { day: "Someday", start: 600, end: 500 }, { day: "Sun", start: 600, end: 500, room: "x".repeat(80) }, null]
  }), {
    title: "", section: "B2", group: "263-101", credits: null, faculty: "A B", note: "",
    meetings: [day, { day: "Sun", start: null, end: null, room: "x".repeat(60) }]
  });
  assert.deepEqual(cleanRecords("broken"), { term: "", sources: [], importedAt: 0, order: [], courses: {} });
  const cleaned = cleanRecords({ term: "269", order: ["cse1111", "CSE 1111", "??"], courses: [] });
  assert.equal(cleaned.term, "");
  assert.deepEqual(cleaned.order, ["CSE 1111"]);
  assert.deepEqual(cleaned.courses["CSE 1111"].meetings, []);
});

test("accepts UIU section names only", () => {
  for (const [input, expected] of [["a", "A"], ["B2", "B2"], ["12345", "12345"], ["", ""], [undefined, ""], ["A-1", null], ["ABC", null]]) {
    assert.equal(normalizeSection(input), expected);
  }
});

test("labels a course with its section and every different room", () => {
  const rooms = ["328", "328", "Lab 5"].map(room => ({ ...day, room }));
  assert.equal(recordLabel({ section: "A", meetings: rooms }), "Section A · Room 328 · Lab 5");
  assert.equal(recordLabel({ section: "", meetings: [] }), "");
  assert.equal(recordLabel(undefined), "");
});

test("removes a course and restores its position and class details", async () => {
  const { send, records, writes } = myCourses({ "CSE 1112": {}, "CSE 1111": record });
  const before = structuredClone(cleanRecords(records()));
  const { removed } = await send({ type: "REMOVE_COURSE_RECORDS", codes: ["cse1111", "CSE 9999"] });
  assert.deepEqual(removed.map(entry => [entry.code, entry.index]), [["CSE 1111", 1]]);
  assert.deepEqual(records().order, ["CSE 1112"]);
  assert.deepEqual(Object.keys(records().courses), ["CSE 1112"]);
  assert.equal(writes.length, 1);
  await send({ type: "ADD_COURSE_RECORDS", entries: removed });
  assert.deepEqual(records(), before);
});

test("the saved exams of a course leave and come back with it in one write", async () => {
  const exam = (code, date) => ({ code, date, start: 540, end: 660 });
  const exams = { term: "263", kind: "final", savedAt: 5, exams: [exam("CSE 1111", "2027-01-16")], midterms: [exam("CSE 1111", "2026-12-05"), exam("CSE 1112", "2026-12-06")] };
  const { send, state, writes } = testService({ courseRecords: { term: "263", order: ["CSE 1111", "CSE 1112"], courses: {} }, examRecords: exams });
  const before = cleanExams(exams);
  const gone = await send({ type: "REMOVE_COURSE_RECORDS", codes: ["CSE 1111"] });
  assert.equal(writes.length, 1);
  assert.deepEqual([state.examRecords.kind, state.examRecords.exams.map(({ code }) => code)], ["midterm", ["CSE 1112"]]);
  await send({ type: "ADD_COURSE_RECORDS", entries: gone.removed, exams: gone.exams });
  assert.deepEqual(cleanExams(state.examRecords), before);
  const all = await send({ type: "REMOVE_COURSE_RECORDS", codes: ["CSE 1111", "CSE 1112"] });
  assert.equal(state.examRecords, null);
  state.examRecords = { term: "271", kind: "midterm", savedAt: 9, exams: [exam("CSE 1111", "2027-04-01")] };
  await send({ type: "ADD_COURSE_RECORDS", entries: all.removed, exams: all.exams });
  assert.deepEqual(cleanExams(state.examRecords).exams.map(({ date }) => date), ["2027-04-01"], "newer exams stay");
});

test("undoes Remove all without overwriting a re-added course's newer room", async () => {
  const { send, records } = myCourses({ "CSE 1111": record, "CSE 1112": { section: "3" } });
  const { removed } = await send({ type: "REMOVE_COURSE_RECORDS", codes: ["CSE 1111", "CSE 1112"] });
  assert.deepEqual(records().order, []);
  await send({ type: "ADD_COURSE_RECORDS", entries: [{ code: "CSE 1111" }] });
  await send({ type: "SAVE_COURSE_RECORD", code: "CSE 1111", record: { section: "b", meetings: [{ room: "703" }] } });
  await send({ type: "ADD_COURSE_RECORDS", entries: removed });
  assert.deepEqual(records().order, ["CSE 1111", "CSE 1112"]);
  assert.equal(recordLabel(records().courses["CSE 1111"]), "Section B · Room 703");
  assert.equal(recordLabel(records().courses["CSE 1112"]), "Section 3");
});

test("refuses invalid codes and sections, and courses that are not in the list", async () => {
  const { send, writes } = myCourses({ "CSE 1111": record });
  assert.equal((await send({ type: "ADD_COURSE_RECORDS", entries: [{ code: "nope" }] })).ok, false);
  assert.equal((await send({ type: "SAVE_COURSE_RECORD", code: "CSE 1111", record: { section: "A-1" } })).ok, false);
  assert.equal((await send({ type: "SAVE_COURSE_RECORD", code: "CSE 1112", record })).ok, false);
  assert.deepEqual(writes, []);
});

test("class times read as one line for the days that share them", () => {
  const record = cleanRecord({ meetings: [
    { day: "Tue", start: 831, end: 910, room: "328" }, { day: "Sat", start: 831, end: 910, room: "328" },
    { day: "Wed", start: 660, end: 750, room: "Lab 2" }, { room: "604" }
  ] });
  assert.deepEqual(record.meetings.map(meeting => meeting.day), ["", "Sat", "Tue", "Wed"]);
  assert.deepEqual(meetingGroups(record).map(({ days, room }) => [days.join(), room]), [["", "604"], ["Sat,Tue", "328"], ["Wed", "Lab 2"]]);
});

test("a removal says where the course came from", () => {
  const source = (more, sources = ["ucam"]) => courseSource(cleanRecords({ sources, order: ["CSE 1111"], courses: { "CSE 1111": more } }), "CSE 1111");
  assert.deepEqual(["ucam", "pdf", "paste", "manual"].map(name => source({ ...record, source: name })),
    ["Imported from UCAM", "Imported from your registration PDF", "Imported from a class routine you pasted", "Added manually"]);
  // Courses of an older version have no source.
  assert.match(source(record), /^Probably imported from UCAM\. An older version/);
  assert.match(source({}), /^Probably added manually\./);
  assert.equal(source(record, []), "Added manually");
  assert.equal(cleanRecord({ source: "toString" }).source, undefined);
  assert.equal(sourcesText(["Imported from UCAM", "Added manually", "Imported from UCAM"]), "2 imported from UCAM, 1 added manually");
});

test("a removal says what happens: only the list changes, never the catalog", () => {
  const facts = more => removalFacts({ list: "My courses", sources: ["Added manually"], ...more }).map(([, value]) => value);
  assert.deepEqual(facts(), ["Added manually.", "Removed from My courses only. It stays in the Course catalog. You can undo it."]);
  assert.equal(facts({ details: true, exams: 1 })[1], "Removed from My courses only, with its class details and saved exam. It stays in the Course catalog. You can undo it.");
  assert.equal(facts({ inCatalog: false })[1], "Removed from My courses only. You can undo it.");
  assert.equal(facts({ sources: ["Added manually", "Added manually"], exams: 2 })[1], "Removed from My courses only, with their saved exams. They stay in the Course catalog. You can undo it.");
});

test("removing a course writes only the list and its exams, never the catalog", async () => {
  const { send, writes } = testService({ courseRecords: { term: "263", order: ["CSE 1111"], courses: { "CSE 1111": record } }, coursePlan: { order: ["CSE 1111"], courses: {} } });
  const before = writes.length;
  await send({ type: "REMOVE_COURSE_RECORDS", codes: ["CSE 1111"] });
  await send({ type: "SAVE_PLAN", plan: null });
  const keys = new Set(writes.slice(before).flatMap(Object.keys));
  assert.ok(keys.size > 0);
  assert.deepEqual([...keys].filter(key => !["courseRecords", "coursePlan", "examRecords"].includes(key)), []);
});

test("a course keeps its source through edits, removal and undo", async () => {
  const { send, records } = myCourses({ "CSE 1111": { ...record, source: "ucam" } });
  await send({ type: "ADD_COURSE_RECORDS", entries: [{ code: "MATH 1151" }] });
  assert.equal(records().courses["MATH 1151"].source, "manual");
  await send({ type: "SAVE_COURSE_RECORD", code: "CSE 1111", record: { section: "B" } });
  assert.deepEqual([records().courses["CSE 1111"].section, records().courses["CSE 1111"].source], ["B", "ucam"]);
  const { removed } = await send({ type: "REMOVE_COURSE_RECORDS", codes: ["CSE 1111"] });
  await send({ type: "ADD_COURSE_RECORDS", entries: removed });
  assert.equal(records().courses["CSE 1111"].source, "ucam");
});
