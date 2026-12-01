const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const CourseData = require("../course-data.js");

const background = readFileSync(join(__dirname, "../background.js"), "utf8");
const classDetails = { room: "604", section: "A2" };
const reviewed = { code: "CSE 1111", classroom: classDetails };

function mockWorker(initial) {
  const state = structuredClone(initial);
  const writes = [];
  const event = { addListener() {} };
  let onMessage;
  vm.runInNewContext(background, {
    CourseData,
    importScripts() {},
    chrome: {
      runtime: {
        getURL: path => path,
        onInstalled: event,
        onStartup: event,
        onMessage: { addListener: listener => { onMessage = listener; } },
      },
      storage: {
        onChanged: event,
        local: {
          get: async () => structuredClone(state),
          set: async changes => {
            writes.push(structuredClone(changes));
            Object.assign(state, structuredClone(changes));
          },
        },
      },
      permissions: { onAdded: event, onRemoved: event },
      tabs: { onUpdated: event },
    },
  });
  const change = request => new Promise(resolve => {
    assert.equal(onMessage({ type: "UPDATE_COURSE_PLAN", ...request }, {}, result => resolve(structuredClone(result))), true);
  });
  return { change, state, writes };
}

test("removes a reviewed course and restores its position and class details together", async () => {
  const { change, state, writes } = mockWorker({
    enrolledCourses: ["CSE 1112", "CSE 1111"],
    classrooms: { "CSE 1111": classDetails },
  });
  const result = await change({ code: "CSE 1111", enrolled: false, expectedRemoval: [reviewed] });
  assert.deepEqual(result.removed, [{ ...reviewed, index: 1 }]);
  assert.deepEqual(writes, [{ enrolledCourses: ["CSE 1112"], classrooms: {} }]);

  await change({ restore: result.removed });
  assert.deepEqual(state, { enrolledCourses: ["CSE 1112", "CSE 1111"], classrooms: { "CSE 1111": classDetails } });
  assert.deepEqual(writes[1], state);
});

test("refuses to remove a course when its saved section changed after review", async () => {
  const updated = { ...classDetails, section: "B3" };
  const { change, writes } = mockWorker({
    enrolledCourses: ["CSE 1111"],
    classrooms: { "CSE 1111": updated },
  });
  const result = await change({ code: "CSE 1111", enrolled: false, expectedRemoval: [reviewed] });
  assert.equal(result.planChanged, true);
  assert.deepEqual(result.classrooms, { "CSE 1111": updated });
  assert.equal(writes.length, 0);
});

test("undoes Remove all without overwriting a re-added course's newer room", async () => {
  const { change, state } = mockWorker({
    enrolledCourses: ["CSE 1111", "CSE 1112"],
    classrooms: { "CSE 1111": classDetails, "CSE 1112": { room: "", section: "3" } },
  });
  const result = await change({
    clear: true,
    expectedRemoval: [reviewed, { code: "CSE 1112", classroom: { room: "", section: "3" } }],
  });
  assert.equal(result.ok, true);
  assert.deepEqual(state, { enrolledCourses: [], classrooms: {} });
  await change({ code: "CSE 1111", enrolled: true });
  await change({ code: "CSE 1111", classroom: "703", section: "b" });
  await change({ restore: result.removed });
  assert.deepEqual(state, {
    enrolledCourses: ["CSE 1111", "CSE 1112"],
    classrooms: { "CSE 1111": { room: "703", section: "B" }, "CSE 1112": { room: "", section: "3" } },
  });
});
