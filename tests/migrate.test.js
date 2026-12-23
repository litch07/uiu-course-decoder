import assert from "node:assert/strict";
import test from "node:test";
import { migrate } from "../src/background/migrate.js";
import { fixture, testStorage } from "./helpers.js";

const empty = { title: "", section: "", group: "", credits: null, faculty: "", note: "", meetings: [] };

test("leaves a fresh install alone", async () => {
  const { storage, state, writes } = testStorage();
  assert.equal(await migrate(storage), false);
  assert.deepEqual(state, {});
  assert.deepEqual(writes, []);
});

test("moves v2.2.0 courses, class details and program, and keeps every other setting", async () => {
  const before = JSON.parse(fixture("storage-v2.2.0.json"));
  const { storage, state } = testStorage(before);
  assert.equal(await migrate(storage), true);
  const { enrolledCourses, classrooms, myProgram, lastSyncedAt, lastSyncResult, examSlotTimes, ...kept } = before;
  assert.deepEqual(state, {
    ...kept,
    migratedFrom: "2.2.0",
    courseRecords: {
      term: "", sources: [], importedAt: 0,
      order: enrolledCourses,
      courses: {
        "CSE 1112": empty,
        "CSE 1111": { ...empty, section: "A2", meetings: [{ day: "", start: null, end: null, room: "604" }] },
        "MATH 1151": { ...empty, section: "C" }
      }
    },
    studentProfile: { program: "BSDS-233", batch: "", major: "" }
  });
});

test("runs once, and finishes a clean-up that was interrupted", async () => {
  const { storage, state, writes } = testStorage(JSON.parse(fixture("storage-v2.2.0.json")));
  await storage.set({ migratedFrom: "2.2.0", courseRecords: { order: ["CSE 3411"], courses: {} } });
  writes.length = 0;
  assert.equal(await migrate(storage), true);
  assert.deepEqual(writes, []);
  assert.deepEqual(state.courseRecords.order, ["CSE 3411"], "newer courses are not overwritten");
  assert.equal(state.enrolledCourses, undefined);
  assert.equal(await migrate(storage), false);
});

test("removes saved exam slot times without touching My courses", async () => {
  const courseRecords = { order: ["CSE 1111"], courses: {} };
  const { storage, state, writes } = testStorage({ courseRecords, examSlotTimes: { T1: { start: "08:30", end: "10:30" } } });
  assert.equal(await migrate(storage), false);
  assert.deepEqual(state, { courseRecords });
  assert.deepEqual(writes, []);
});

test("clears the old update status even when the courses were already moved", async () => {
  const { storage, state } = testStorage({ migratedFrom: "2.2.0", lastSyncedAt: 5, courseRecords: { order: ["CSE 1111"], courses: {} } });
  await migrate(storage);
  assert.deepEqual(state, { migratedFrom: "2.2.0", courseRecords: { order: ["CSE 1111"], courses: {} } });
});

test("keeps what it can from broken data", async () => {
  const broken = [
    [{ enrolledCourses: "CSE 1111", classrooms: null, myProgram: 7 }, []],
    [{ enrolledCourses: [null, "not a code", "cse1111", "CSE 1111"], classrooms: [] }, ["CSE 1111"]],
    [{ enrolledCourses: ["CSE 1111"], classrooms: { "CSE 1111": { room: 604, section: "A-1" } } }, ["CSE 1111"]],
    [{ classrooms: { "CSE 1111": { room: "604", section: "A" } }, myProgram: "GONE-1" }, []]
  ];
  for (const [stored, order] of broken) {
    const { storage, state } = testStorage(stored);
    await migrate(storage);
    assert.deepEqual(state.courseRecords.order, order);
    for (const code of order) assert.deepEqual(state.courseRecords.courses[code], empty);
    assert.deepEqual(state.studentProfile, { program: "", batch: "", major: "" });
    assert.equal(state.classrooms, undefined);
  }
});
