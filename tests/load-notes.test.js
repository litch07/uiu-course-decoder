import assert from "node:assert/strict";
import test from "node:test";
import { createLoadNotes } from "../src/shared/load-notes.js";
import { KEYS } from "../src/shared/storage.js";
import { testStorage } from "./helpers.js";

test("why a load saved nothing is told once", async () => {
  const notes = createLoadNotes(testStorage().storage);
  await notes.keep("results", { ok: true, status: "signed-out", tabId: 7 });
  await notes.keep("plan", { ok: true, status: "empty" });
  assert.deepEqual(await notes.take("results"), { status: "signed-out", tabId: 7 });
  assert.deepEqual(await notes.take("plan"), { status: "empty" });
  assert.deepEqual([await notes.take("results"), await notes.take("plan")], [null, null], "not again after a reload");
  await notes.keep("results", { ok: true, status: "slow", tabId: 7 });
  await notes.keep("results", { ok: true, status: "ok" });
  assert.equal(await notes.take("results"), null, "a later load that worked ends it");
});

test("read but not saved is kept too, and what needs a review is not a failure", async () => {
  const notes = createLoadNotes(testStorage().storage);
  await notes.keep("classes", { ok: false, status: "ok", capture: {} });
  assert.deepEqual(await notes.take("classes"), { status: "not-saved" });
  await notes.keep("classes", { ok: true, status: "ok", review: true });
  assert.equal(await notes.take("classes"), null);
});

test("the note goes when that kind of data is saved in any way, and other data leaves it", async () => {
  const notes = createLoadNotes(testStorage().storage);
  await Promise.all(["classes", "plan", "results", "exams"].map(page => notes.keep(page, { ok: true, status: "signed-out" })));
  await notes.saved([KEYS.academicRecord, KEYS.studentProfile]);
  assert.equal(await notes.take("results"), null);
  assert.ok(await notes.take("classes") && await notes.take("plan") && await notes.take("exams"));
  await notes.saved([KEYS.courseRecords, KEYS.draftCourses, KEYS.examRecords]);
  assert.deepEqual([await notes.take("classes"), await notes.take("plan"), await notes.take("exams")], [null, null, null]);
});
