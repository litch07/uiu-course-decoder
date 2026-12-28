import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord, cleanRecords, meetingGroups, normalizeSection, recordLabel } from "../src/shared/course-records.js";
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
