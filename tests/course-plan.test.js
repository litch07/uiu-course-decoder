import assert from "node:assert/strict";
import test from "node:test";
import { testService } from "./helpers.js";

const classDetails = { room: "604", section: "A2" };
const reviewed = { code: "CSE 1111", classroom: classDetails };
const plan = (initial) => {
  const { send, state, writes } = testService(initial);
  return { change: request => send({ type: "UPDATE_COURSE_PLAN", ...request }), state, writes };
};

test("removes a reviewed course and restores its position and class details together", async () => {
  const { change, state, writes } = plan({ enrolledCourses: ["CSE 1112", "CSE 1111"], classrooms: { "CSE 1111": classDetails } });
  const result = await change({ code: "CSE 1111", enrolled: false, expectedRemoval: [reviewed] });
  assert.deepEqual(result.removed, [{ ...reviewed, index: 1 }]);
  assert.deepEqual(writes, [{ enrolledCourses: ["CSE 1112"], classrooms: {} }]);
  await change({ restore: result.removed });
  assert.deepEqual(state, { enrolledCourses: ["CSE 1112", "CSE 1111"], classrooms: { "CSE 1111": classDetails } });
});

test("refuses to remove a course when its saved section changed after review", async () => {
  const updated = { ...classDetails, section: "B3" };
  const { change, writes } = plan({ enrolledCourses: ["CSE 1111"], classrooms: { "CSE 1111": updated } });
  const result = await change({ code: "CSE 1111", enrolled: false, expectedRemoval: [reviewed] });
  assert.equal(result.planChanged, true);
  assert.deepEqual(result.classrooms, { "CSE 1111": updated });
  assert.equal(writes.length, 0);
});

test("undoes Remove all without overwriting a re-added course's newer room", async () => {
  const { change, state } = plan({
    enrolledCourses: ["CSE 1111", "CSE 1112"],
    classrooms: { "CSE 1111": classDetails, "CSE 1112": { room: "", section: "3" } }
  });
  const result = await change({ clear: true, expectedRemoval: [reviewed, { code: "CSE 1112", classroom: { room: "", section: "3" } }] });
  assert.equal(result.ok, true);
  assert.deepEqual(state, { enrolledCourses: [], classrooms: {} });
  await change({ code: "CSE 1111", enrolled: true });
  await change({ code: "CSE 1111", classroom: "703", section: "b" });
  await change({ restore: result.removed });
  assert.deepEqual(state, {
    enrolledCourses: ["CSE 1111", "CSE 1112"],
    classrooms: { "CSE 1111": { room: "703", section: "B" }, "CSE 1112": { room: "", section: "3" } }
  });
});

test("rejects an invalid section", async () => {
  const { change } = plan({ enrolledCourses: ["CSE 1111"] });
  const result = await change({ code: "CSE 1111", classroom: "604", section: "A-1" });
  assert.equal(result.ok, false);
});
