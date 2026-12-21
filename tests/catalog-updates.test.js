import assert from "node:assert/strict";
import test from "node:test";
import { testService } from "./helpers.js";

const first = "CSE 9100";
const second = "CSE 9200";
const bundled = { [first]: { name: "First course" }, [second]: { name: "Second course" } };
const shared = { ...bundled, [second]: { name: "Second course", prerequisites: [first] } };
const reversed = { ...bundled[first], prerequisites: [second] };

test("blocks an update that would create a cycle with a saved prerequisite", async () => {
  const { send, writes } = testService({ userCourses: { [first]: reversed } }, { bundled, shared });
  const preview = await send({ type: "SYNC_COURSES" });
  assert.equal(preview.success, false);
  assert.match(preview.error, /prerequisite cycle/i);
  assert.deepEqual(writes, []);
});

test("rechecks merged prerequisites when an edit lands after review", async () => {
  const { send, state, writes } = testService({}, { bundled, shared });
  const preview = await send({ type: "SYNC_COURSES" });
  assert.equal(preview.success, true);
  const edit = await send({ type: "EDIT_COURSE", code: first, previous: bundled[first], incoming: reversed });
  assert.equal(edit.ok, true);
  const result = await send({ type: "APPLY_CATALOG_UPDATE", catalog: preview.catalog, baselineRevision: preview.baselineRevision });
  assert.equal(result.success, false);
  assert.match(result.error, /prerequisite cycle/i);
  assert.equal(writes.length, 1);
  assert.deepEqual(state.userCourses[first], reversed);
  assert.equal(state.remoteCourses, undefined);
});

test("applies a compatible update when a prerequisite is already in Trash", async () => {
  const replacement = { ...shared, [second]: { ...shared[second], credits: 3 } };
  const { send, state } = testService({ softDeletedCourses: [first] }, { bundled: shared, shared: replacement });
  const preview = await send({ type: "SYNC_COURSES" });
  assert.equal(preview.success, true);
  assert.deepEqual(preview.stats.updatedDetails, { [second]: ["Credits"] });
  const applied = await send({ type: "APPLY_CATALOG_UPDATE", catalog: preview.catalog, baselineRevision: preview.baselineRevision });
  assert.equal(applied.success, true);
  assert.equal(state.courses[second].credits, 3);
  assert.equal(state.courses[first], undefined);
  assert.equal(state.lastSyncResult.updated, 1);
});

test("refuses an update reviewed against an older shared catalog", async () => {
  const { send } = testService({ remoteCourses: bundled }, { bundled, shared });
  const result = await send({ type: "APPLY_CATALOG_UPDATE", catalog: shared, baselineRevision: "{}" });
  assert.equal(result.success, false);
  assert.match(result.error, /changed since review/);
});

test("moves legacy Trash keys to the current names", async () => {
  const { service, state } = testService({ hiddenCourses: [first], permanentlyDeletedCourses: [second] }, { bundled });
  await service.rebuild();
  assert.deepEqual(state.softDeletedCourses, [first]);
  assert.deepEqual(state.hardDeletedCourses, [second]);
  assert.equal(state.hiddenCourses, undefined);
  assert.equal(state.permanentlyDeletedCourses, undefined);
  assert.deepEqual(Object.keys(state.courses), []);
});

test("drops a saved edit that matches the shared catalog", async () => {
  const { service, state } = testService({ userCourses: { [first]: { name: "First course" } } }, { bundled });
  await service.rebuild();
  assert.deepEqual(state.userCourses, {});
});

test("imports name-only entries without losing details, and rejects new cycles", async () => {
  const { send, state } = testService({}, { bundled: shared });
  const renamed = await send({ type: "ADD_COURSES", importBatch: true,
    entries: [{ code: second, incoming: { name: "Renamed" }, isNameOnly: true }, { code: "NEW 1000", incoming: { name: "New" } }] });
  assert.deepEqual([renamed.ok, renamed.addedCount, renamed.updatedCount], [true, 1, 1]);
  assert.deepEqual(state.courses[second].prerequisites, [first]);
  assert.equal(state.courses[second].name, "Renamed");
  const cycle = await send({ type: "ADD_COURSES", entries: [{ code: first, incoming: reversed }] });
  assert.equal(cycle.ok, false);
  assert.match(cycle.validationError, /cycle/);
});

test("moves to Trash, restores, and deletes permanently", async () => {
  const { send, state } = testService({ userCourses: { "NEW 1000": { name: "New" } } }, { bundled });
  assert.equal((await send({ type: "UPDATE_TRASH", action: "move", code: "new1000" })).count, 1);
  assert.equal(state.courses["NEW 1000"], undefined);
  assert.equal((await send({ type: "UPDATE_TRASH", action: "restore", codes: ["NEW 1000"] })).count, 1);
  assert.equal(state.courses["NEW 1000"].name, "New");
  await send({ type: "UPDATE_TRASH", action: "move", code: "NEW 1000" });
  await send({ type: "UPDATE_TRASH", action: "delete", code: "NEW 1000" });
  assert.deepEqual(state.hardDeletedCourses, ["NEW 1000"]);
  assert.equal(state.userCourses["NEW 1000"], undefined);
});
