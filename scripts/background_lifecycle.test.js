const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const CourseData = require("../course-data.js");

const background = readFileSync(join(__dirname, "../background.js"), "utf8");
const first = "CSE 9100";
const second = "CSE 9200";
const bundled = {
  [first]: { name: "First course" },
  [second]: { name: "Second course" },
};
const remote = {
  ...bundled,
  [second]: { name: "Second course", prerequisites: [first] },
};
const reversePrerequisite = { ...bundled[first], prerequisites: [second] };

function mockWorker(initial = {}, options = {}) {
  const state = structuredClone(initial);
  const writes = [];
  const event = { addListener() {} };
  let installed;
  let onMessage;
  vm.runInNewContext(background, {
    Blob,
    CourseData,
    console: { warn() {}, error() {} },
    fetch: async url => url === "courses.json"
      ? { ok: true, json: async () => structuredClone(options.bundled || bundled) }
      : { ok: true, text: async () => JSON.stringify(options.remote || remote) },
    chrome: {
      runtime: {
        getURL: path => path,
        onInstalled: { addListener: listener => { installed = listener; } },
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
      tabs: { onUpdated: event, query: async () => [] },
    },
  });
  const send = request => new Promise(resolve => {
    assert.equal(onMessage(request, {}, result => resolve(structuredClone(result))), true);
  });
  return { state, writes, installed, send };
}

test("initializes website defaults on install and preserves an empty list on upgrade", async () => {
  const fresh = mockWorker();
  await fresh.installed({ reason: "install" });
  assert.deepEqual(fresh.state.allowedSites, ["ucam.uiu.ac.bd", "elms.uiu.ac.bd", "docs.google.com"]);

  const existing = mockWorker({ allowedSites: [] });
  await existing.installed({ reason: "update" });
  assert.deepEqual(existing.state.allowedSites, []);
  assert.ok(existing.writes.every(write => !Object.hasOwn(write, "allowedSites")));
});

test("blocks a catalog update that would create a cycle with a saved prerequisite", async () => {
  const { send, writes } = mockWorker({ userCourses: { [first]: reversePrerequisite } });
  const preview = await send({ type: "SYNC_COURSES" });
  assert.equal(preview.success, false);
  assert.match(preview.error, /prerequisite cycle/i);
  assert.deepEqual(writes, []);
});

test("rechecks merged prerequisites when an edit lands after review", async () => {
  const { send, state, writes } = mockWorker();
  const preview = await send({ type: "SYNC_COURSES" });
  assert.equal(preview.success, true);
  const edit = await send({ type: "EDIT_COURSE", code: first, previous: bundled[first], incoming: reversePrerequisite });
  assert.equal(edit.ok, true);

  const result = await send({ type: "APPLY_CATALOG_UPDATE", catalog: preview.catalog, baselineRevision: preview.baselineRevision });
  assert.equal(result.success, false);
  assert.match(result.error, /prerequisite cycle/i);
  assert.equal(writes.length, 1);
  assert.deepEqual(state.userCourses[first], reversePrerequisite);
  assert.equal(state.remoteCourses, undefined);
});

test("applies a compatible update when a prerequisite is already in Trash", async () => {
  const replacement = { ...remote, [second]: { ...remote[second], credits: 3 } };
  const { send, state } = mockWorker({ softDeletedCourses: [first] }, { bundled: remote, remote: replacement });
  const preview = await send({ type: "SYNC_COURSES" });
  assert.equal(preview.success, true);
  const applied = await send({ type: "APPLY_CATALOG_UPDATE", catalog: preview.catalog, baselineRevision: preview.baselineRevision });
  assert.equal(applied.success, true);
  assert.equal(state.courses[second].credits, 3);
  assert.equal(state.courses[first], undefined);
});
