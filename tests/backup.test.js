import assert from "node:assert/strict";
import test from "node:test";
import { createCatalogService } from "../src/background/catalog-service.js";
import { backupSummary, BACKUP_KEYS, makeBackup, readBackup, restorePlan } from "../src/shared/backup.js";
import { KEYS } from "../src/shared/storage.js";
import { testService, testStorage } from "./helpers.js";

const bundled = { "CSE 1111": { name: "Programming", credits: 3, prerequisites: ["None"] }, "CSE 1115": { name: "OOP", credits: 3, prerequisites: ["CSE 1111"] } };
const stored = {
  courses: bundled, userCourses: { "ART 1000": { name: "Drawing" }, "CSE 1115": { name: "My name" } }, softDeletedCourses: ["CSE 1111"],
  courseRecords: { term: "263", order: ["CSE 1115"], courses: { "CSE 1115": { section: "A" } } }, draftCourses: { order: ["CSE 1111"], courses: {} },
  academicRecord: { loadedAt: 1, source: "ucam", attempts: [{ term: "251", code: "CSE 1111", grade: "A" }], marked: [] },
  studentProfile: { program: "BSCSE-current", batch: "251", major: "software" }, mode: "inline", showPrerequisites: true, allowedSites: ["ucam.uiu.ac.bd"],
  eveningReminder: { on: true, time: 1200, shownOn: "" }, academicCalendars: { big: true }, pendingImport: { text: "x" }, dataFeed: {}
};
const text = options => JSON.stringify(makeBackup(stored, { now: 0, ...options }));

test("a backup holds what the student saved, and the results only when asked", () => {
  const { createdAt, data } = readBackup(text());
  assert.equal(createdAt, 0);
  for (const key of ["courses", "academicCalendars", "pendingImport", "dataFeed", "academicRecord", "examRecords"]) assert.equal(key in data, false, key);
  assert.deepEqual(data.courseRecords.order, ["CSE 1115"]);
  assert.equal(readBackup(text({ withRecord: true })).data.academicRecord.attempts.length, 1);
  assert.deepEqual(backupSummary(data), ["1 course in My courses", "1 course in My plan", "2 courses you added or edited", "Settings"]);
});

test("every key that holds something of the student is in the backup or left out on purpose", () => {
  const leftOut = ["courses", "catalogDiagnostics", "remoteCourses", "liveExams", "slotReviews", "dataFeed", "catalogBackup", "programData", "academicCalendars", "updateNotice",
    "pendingImport", "welcomeDismissed", "advisingSheet", "studentDetails", "accessDismissed", "closedLines", "migratedFrom"];
  assert.deepEqual(Object.keys(KEYS).filter(name => !BACKUP_KEYS.includes(KEYS[name])).sort(), leftOut.sort());
});

test("other files are refused with a reason, and broken values are left out", () => {
  for (const bad of ["", "[]", "{}", '{"app":"other","backup":1,"data":{}}']) assert.throws(() => readBackup(bad), /not a backup/);
  assert.throws(() => readBackup('{"app":"uiu-course-decoder","backup":2,"data":{"mode":"inline"}}'), /newer version/);
  assert.throws(() => readBackup('{"app":"uiu-course-decoder","backup":1,"data":{"mode":"loud"}}'), /empty/);
  const { data } = readBackup(JSON.stringify({ app: "uiu-course-decoder", backup: 1, data: { mode: "inline", theme: 5, allowedSites: ["javascript:alert(1)", "https://Example.com/x", 3],
    userCourses: { bad: { name: "x" }, "ok 1": { name: "Fine" }, "NO 2": {} }, showExamInfo: "yes", unknown: 1 } }));
  assert.deepEqual(data, { userCourses: { "OK 1": { name: "Fine" } }, mode: "inline", allowedSites: ["example.com"] });
});

test("a restore replaces what is there, builds the catalog again and can be undone", async () => {
  const before = { courseRecords: { term: "271", order: ["ENG 1011"], courses: {} }, showExamInfo: true, academicRecord: { marked: ["ENG 1011"], attempts: [] }, allowedSites: ["docs.google.com"] };
  const { send, state } = testService(before, { bundled });
  const undo = makeBackup(before, { withRecord: true }).data;
  assert.equal((await send({ type: "RESTORE_BACKUP", data: readBackup(text()).data })).ok, true);
  assert.deepEqual(state.courseRecords.order, ["CSE 1115"]);
  assert.equal("showExamInfo" in state, false, "the file does not have it");
  assert.deepEqual(state.academicRecord.marked, ["ENG 1011"], "results stay when the file has none");
  assert.deepEqual([Object.keys(state.courses).sort(), state.courses["CSE 1115"].name], [["ART 1000", "CSE 1115"], "My name"]);
  await send({ type: "RESTORE_BACKUP", data: undo, exact: true });
  assert.deepEqual([state.courseRecords.order, state.showExamInfo, Object.keys(state.courses).sort()], [["ENG 1011"], true, ["CSE 1111", "CSE 1115"]]);
  assert.deepEqual(restorePlan({}).set, {});
  assert.equal((await send({ type: "RESTORE_BACKUP", data: {} })).ok, false);
});

test("prerequisites in a backup that go in a circle with the catalog give way, and the rest is restored", async () => {
  const { send, state } = testService({ mode: "tooltip" }, { bundled });
  const data = { mode: "inline", userCourses: { "CSE 1111": { name: "x", prerequisites: ["CSE 1115"] },
    "ART 1000": { name: "A", prerequisites: ["ART 2000"] }, "ART 2000": { name: "B", prerequisites: ["ART 1000"] } } };
  assert.deepEqual(await send({ type: "RESTORE_BACKUP", data }), { ok: true, replaced: ["CSE 1111", "ART 1000"] });
  assert.equal(state.mode, "inline");
  assert.equal(state.courses["CSE 1111"].name, "x");
  assert.deepEqual(state.courses["CSE 1111"].prerequisites, ["None"]);
  assert.deepEqual([state.courses["ART 1000"].prerequisites, state.courses["ART 2000"].prerequisites], [[], ["ART 1000"]]);
});

test("a restore that is interrupted removes nothing", async () => {
  const { storage, state } = testStorage({ draftCourses: { order: ["CSE 1111"], courses: {} }, mode: "tooltip" });
  const failing = { ...storage, set: async () => { throw new Error("disk full"); } };
  const service = createCatalogService({ storage: failing, loadBundled: async () => bundled, log: {} });
  assert.equal((await service.handle({ type: "RESTORE_BACKUP", data: { mode: "inline" } })).ok, false);
  assert.deepEqual(state.draftCourses.order, ["CSE 1111"]);
});
