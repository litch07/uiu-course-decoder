import assert from "node:assert/strict";
import test from "node:test";
import { createCatalogService } from "../src/background/catalog-service.js";
import { examPair } from "../src/shared/catalog.js";
import { KEYS, MESSAGES } from "../src/shared/storage.js";
import { testStorage } from "./helpers.js";

test("Course data reverts persisted UCAM slots and a late read cannot put them back in the view", async t => {
  const personal = "CSE 1111";
  const regular = "CSE 2213";
  const bundled = {
    [personal]: { name: "Programming", examDay: "Day 1", examSlot: "T1" },
    [regular]: { name: "Discrete Mathematics", examDay: "Day 2", examSlot: "T2" }
  };
  const own = { [personal]: { ...bundled[personal], examDay: "Day 3", examSlot: "T3" } };
  const { state: stored, storage } = testStorage({ [KEYS.userCourses]: own, [KEYS.liveExams]: { term: "271", slots: {
    [personal]: { was: ["Day 1", "T1"], now: ["Day 5", "T1"], own: ["Day 3", "T3"] },
    [regular]: { was: ["Day 2", "T2"], now: ["Day 6", "T2"] }
  } } });
  const service = createCatalogService({
    storage, session: testStorage().storage, loadBundled: async () => bundled, loadAliases: async () => ({})
  });
  await service.rebuild();

  let onChanged, release;
  let holdRead = false;
  const previousChrome = globalThis.chrome;
  t.after(() => {
    if (previousChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = previousChrome;
  });
  globalThis.chrome = {
    runtime: { getURL: path => path, sendMessage: message => service.handle(message) },
    storage: {
      local: { get: async () => {
        const snapshot = structuredClone(stored);
        if (holdRead) {
          holdRead = false;
          await new Promise(resolve => { release = resolve; });
        }
        return snapshot;
      } },
      onChanged: { addListener: listener => { onChanged = listener; } }
    }
  };
  t.mock.method(globalThis, "fetch", async path => ({ json: async () => path === "courses.json" ? bundled : {} }));
  const { load, state, send, subscribe } = await import("../src/popup/store.js");
  const changedKeys = [KEYS.liveExams, KEYS.courses];
  const seen = [];
  subscribe(keys => seen.push({ keys: [...keys], personal: examPair(state.catalog[personal]) }));
  await load();
  assert.deepEqual(examPair(state.catalog[personal]), ["Day 5", "T1"]);
  holdRead = true;
  const oldRead = onChanged({ [KEYS.liveExams]: {} }, "local");

  await send({ type: MESSAGES.revertExamSlots, code: personal }, changedKeys);
  assert.deepEqual(Object.keys(stored[KEYS.liveExams].slots), [regular]);
  assert.deepEqual(stored[KEYS.userCourses], own);
  assert.deepEqual(examPair(stored[KEYS.courses][personal]), ["Day 3", "T3"]);
  assert.deepEqual(seen, [{ keys: changedKeys, personal: ["Day 3", "T3"] }]);
  release();
  await oldRead;
  assert.deepEqual(examPair(state.catalog[personal]), ["Day 3", "T3"]);
  assert.deepEqual(seen.at(-1).personal, ["Day 3", "T3"]);

  await send({ type: MESSAGES.revertExamSlots, code: regular }, changedKeys);
  assert.equal(stored[KEYS.liveExams], null);
  assert.deepEqual(examPair(stored[KEYS.courses][regular]), ["Day 2", "T2"]);
  await load();
  assert.deepEqual(state.layers.live.slots, {});
  assert.deepEqual(examPair(state.catalog[personal]), ["Day 3", "T3"]);
  assert.deepEqual(examPair(state.catalog[regular]), ["Day 2", "T2"]);
});
