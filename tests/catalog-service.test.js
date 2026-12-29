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

test("adding by hand never replaces a course that is there or in Trash", async () => {
  const { send, state } = testService({ userCourses: { "NEW 1000": { name: "New" } }, softDeletedCourses: ["NEW 1000"] }, { bundled: shared });
  const add = code => send({ type: "ADD_COURSES", entries: [{ code, incoming: { name: "Typed" } }] });
  assert.match((await add("cse9200")).validationError, /CSE 9200 is already in your catalog/);
  assert.match((await add("NEW 1000")).validationError, /in Trash/);
  assert.deepEqual(state.userCourses, { "NEW 1000": { name: "New" } });
  assert.equal((await add("NEW 2000")).ok, true);
  await send({ type: "UPDATE_TRASH", action: "restore", code: "NEW 1000" });
  await send({ type: "UPDATE_TRASH", action: "move", code: second });
  await send({ type: "UPDATE_TRASH", action: "delete", code: second });
  assert.equal((await add(second)).ok, true, "a course that was deleted for good can be added again");
  assert.equal(state.courses[second].name, "Typed");
});

test("prerequisites that go in a circle are refused in every program, also through a course in Trash", async () => {
  const program = { ...bundled, [second]: { name: "Second course", prerequisites: ["None"],
    prerequisiteVariants: { "BSDS-233": { prerequisites: [first], source: "Syllabus" } } } };
  const edit = { type: "EDIT_COURSE", code: first, previous: bundled[first], incoming: reversed };
  assert.match((await testService({}, { bundled: program }).send(edit)).validationError, /Circular prerequisites: CSE 9100 requires CSE 9200, which requires CSE 9100/);
  const inTrash = testService({ softDeletedCourses: [second] }, { bundled: shared });
  assert.match((await inTrash.send(edit)).validationError, /Circular prerequisites/);
  assert.match((await inTrash.send({ type: "ADD_COURSES", importBatch: true, entries: [{ code: first, incoming: reversed }] })).validationError, /Circular prerequisites/);
  const deleted = testService({ hardDeletedCourses: [second] }, { bundled: shared });
  assert.equal((await deleted.send(edit)).ok, true);
});

test("imports name-only entries without losing details, and rejects new cycles", async () => {
  const { send, state } = testService({}, { bundled: shared });
  const renamed = await send({ type: "ADD_COURSES", importBatch: true,
    entries: [{ code: second, incoming: { name: "Renamed" }, isNameOnly: true }, { code: "NEW 1000", incoming: { name: "New" } }] });
  assert.deepEqual([renamed.ok, renamed.addedCount, renamed.updatedCount], [true, 1, 1]);
  assert.deepEqual(state.courses[second].prerequisites, [first]);
  assert.equal(state.courses[second].name, "Renamed");
  const cycle = await send({ type: "ADD_COURSES", importBatch: true, entries: [{ code: first, incoming: reversed }] });
  assert.equal(cycle.ok, false);
  assert.match(cycle.validationError, /Circular prerequisites/);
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
