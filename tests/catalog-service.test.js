import assert from "node:assert/strict";
import test from "node:test";
import { testService } from "./helpers.js";

const first = "CSE 9100";
const second = "CSE 9200";
const bundled = { [first]: { name: "First course" }, [second]: { name: "Second course" } };
const shared = { ...bundled, [second]: { name: "Second course", prerequisites: [first] } };
const reversed = { ...bundled[first], prerequisites: [second] };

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
