import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { cleanPlan } from "../src/shared/course-plan.js";
import { cleanRecords } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { startStrip } from "../src/shared/page-save.js";
import { cleanAcademicRecord } from "../src/shared/record.js";
import { missedRows, parseRoutine } from "../src/shared/routine-import.js";
import { MESSAGES } from "../src/shared/storage.js";
import { LOCAL_ONLY } from "../src/shared/words.js";
import { fixture, testService } from "./helpers.js";

const NOW = new Date(2026, 11, 22, 10).getTime();
const one = { title: "", section: "A", group: "", credits: null, meetings: [{ day: "Sat", start: 510, end: 590, room: "" }] };
const student = { name: "Test Student", id: "0119990042" };
const exam = date => ({ code: "CSE 1111", date, start: 540, end: 660 });

test("rows of the class routine that were not understood are counted", () => {
  const text = fixture("ucam-paste.txt");
  const missed = value => missedRows(value, parseRoutine(value));
  assert.equal(missed(text), 0);
  assert.equal(missed(text + "\nCSE 2213 (A)\tTo be announced"), 1);
  assert.equal(missed(text + "\nLab group\t02:00 PM-04:30 PM"), 1);
});

test("a press on a page of UIU only keeps what was read for the review, for every kind", async () => {
  const attempt = { term: "243", code: "CSE 1111", title: "", credits: 3, grade: "A", status: "" };
  const captures = {
    classes: { status: "ok", term: "263", text: "Saturday\nCSE 1111 (A)\t08:30 AM-09:50 AM", titles: {} },
    plan: { kind: "plan", term: "271", courses: [{ code: "CSE 1111" }] },
    results: { kind: "results", program: "BSCSE", batch: "243", attempts: [attempt], student },
    exams: { kind: "exams", records: { term: "263", kind: "midterm", exams: [exam("2027-01-05")] }, skipped: 1 }
  };
  for (const [kind, capture] of Object.entries(captures)) {
    const { send, state } = testService({}, { now: () => NOW });
    assert.deepEqual(await send({ type: "SAVE_CAPTURE", capture }), { ok: true });
    assert.deepEqual([Object.keys(state), state.pendingImport.kind ?? "classes"], [["pendingImport"], kind], "nothing else is saved");
  }
  const { send, state } = testService({}, { now: () => NOW });
  for (const capture of [null, { text: "Nothing here" }, { kind: "exams", records: { exams: [] } }, { kind: "results", attempts: [] }]) {
    assert.deepEqual(await send({ type: "SAVE_CAPTURE", capture }), { ok: false, empty: true });
  }
  assert.deepEqual(state, {});
});

test("the scripts on web pages have no message that saves the student's data", () => {
  const folder = new URL("../src/content/", import.meta.url);
  const code = readdirSync(folder).filter(name => name.endsWith(".js")).map(name => readFileSync(new URL(name, folder), "utf8")).join("\n");
  const sent = [...code.matchAll(/MESSAGES\.(\w+)/g)].map(match => match[1]);
  assert.deepEqual([...new Set(sent)].sort(), ["checkExams", "openCalendarGuide", "reviewExamSlots", "saveCapture"]);
  for (const name of sent) assert.ok(MESSAGES[name], name);
  assert.doesNotMatch(code, /storage\.local\.(?:set|remove|clear)/);
});

const saveClasses = { type: "IMPORT_ROUTINE", routine: { term: "263", courses: [{ code: "CSE 1111", ...one }] }, source: "ucam" };

test("Undo puts the classes back until something newer is saved", async () => {
  const { send, state, session } = testService({}, { now: () => NOW });
  const first = await send(saveClasses);
  assert.deepEqual(state.courseRecords.order, ["CSE 1111"]);
  assert.ok(session.undo.classes);
  assert.deepEqual(await send({ type: "UNDO_SAVE", id: first.undo }), { ok: true, kind: "classes" });
  assert.equal("courseRecords" in state, false, "nothing was saved before");
  assert.equal((await send({ type: "UNDO_SAVE", id: first.undo })).ok, false, "only once");

  const { undo } = await send(saveClasses);
  await send({ type: "SAVE_COURSE_RECORD", code: "CSE 1111", record: { ...one, note: "Mine" } });
  assert.deepEqual(await send({ type: "UNDO_SAVE", id: undo }), { ok: false, changed: true });
  assert.equal(state.courseRecords.courses["CSE 1111"].note, "Mine");
  assert.equal((await send({ type: "UNDO_SAVE", id: "" })).ok, false);
});

test("each kind keeps its own Undo", async () => {
  const { send, state } = testService({}, { now: () => NOW });
  const classes = await send(saveClasses);
  const plan = await send({ type: "SAVE_PLAN", taken: { term: "271", courses: [{ code: "CSE 1111" }] } });
  assert.equal((await send({ type: "UNDO_SAVE", id: classes.undo })).ok, true);
  assert.deepEqual(state.draftCourses.order, ["CSE 1111"]);
  assert.equal((await send({ type: "UNDO_SAVE", id: plan.undo })).ok, true);
});

test("results bring the program and the name along, and Undo takes all of it back", async () => {
  const { send, state } = testService({}, { now: () => NOW });
  const attempts = [{ term: "243", code: "CSE 1111", title: "", credits: 3, grade: "A", status: "" }];
  const { undo } = await send({ type: "SAVE_RESULTS", source: "ucam", results: { attempts }, student, profile: { program: "BSCSE-current", batch: "243" } });
  assert.deepEqual([state.studentProfile.program, state.studentDetails, state.academicRecord.attempts.length], ["BSCSE-current", student, 1]);
  await send({ type: "UNDO_SAVE", id: undo });
  assert.deepEqual([state.studentProfile, state.studentDetails, state.academicRecord], [undefined, undefined, undefined]);
});

test("the strip offers the import, or says what is saved, and every button leads to the review", () => {
  const now = new Date(NOW);
  const classes = own => cleanRecords({ term: "263", order: ["CSE 1111"], courses: { "CSE 1111": one }, ...own });
  const text = (page, saved) => {
    const { kind, text: line, buttons } = startStrip(page, saved, now);
    assert.deepEqual(buttons.map(({ act }) => act), [{ review: true }]);
    return [kind, line, buttons[0].label];
  };
  assert.deepEqual(text("classes", cleanRecords(null)), ["start", "Import these classes into", "Import classes"]);
  assert.equal(startStrip("classes", cleanRecords(null), now).note, "You review them before anything is saved. " + LOCAL_ONLY);
  assert.deepEqual(text("classes", classes({ importedAt: new Date(2026, 11, 21).getTime(), sources: ["ucam"] })),
    ["saved", "Your Fall 2026 classes are available on this device. Last update 21 Dec.", "Review update"]);
  assert.equal(text("classes", classes())[0], "start", "added by hand");
  assert.deepEqual(text("plan", cleanPlan({ term: "271", order: ["CSE 1111"], courses: { "CSE 1111": { taken: true } } })), ["saved", "Your Spring 2027 plan is available in My plan.", "Review update"]);
  assert.equal(text("results", cleanAcademicRecord(null))[2], "Import results");
  const final = date => cleanExams({ kind: "final", savedAt: NOW, exams: [exam(date)] });
  assert.deepEqual(text("exams", final("2027-01-25")), ["saved", "Your final exams are available on this device. Last update 22 Dec.", "Review update"]);
  assert.equal(text("exams", final("2026-12-01"))[0], "start", "they are over");
});
