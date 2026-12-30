import assert from "node:assert/strict";
import test from "node:test";
import { createCatalogService } from "../src/background/catalog-service.js";
import { catalogLayers, examPair, mergeLayers, pendingExamOverrides } from "../src/shared/catalog.js";
import { myChanges } from "../src/shared/catalog-page.js";
import { slotChanges } from "../src/shared/exam-check.js";
import { KEYS, MESSAGES } from "../src/shared/storage.js";
import { testService, testStorage } from "./helpers.js";

test("Use catalog slot clears the personal slot and live override together and survives a reload", async () => {
  const editedSlot = "CSE 3421";
  const editedDetails = "CSE 2213";
  const differentFromCatalog = "CSE 3313";
  const bundled = {
    [editedSlot]: { name: "Software Engineering", credits: 3, examDay: "Day 5", examSlot: "T3" },
    [editedDetails]: { name: "Discrete Mathematics", credits: 3, examDay: "Day 3", examSlot: "T2" },
    [differentFromCatalog]: { name: "Computer Architecture", examDay: "Day 1", examSlot: "T3" }
  };
  const details = { name: "My Discrete Mathematics", credits: 4, prerequisites: [editedSlot] };
  const { state, storage, writes } = testStorage({ [KEYS.userCourses]: {
    [editedSlot]: { ...bundled[editedSlot], examDay: "Day 7", examSlot: "T3" },
    [editedDetails]: { ...details, examDay: "Day 6", examSlot: "T1" },
    [differentFromCatalog]: { ...bundled[differentFromCatalog], examDay: "Day 4", examSlot: "T1" }
  } });
  const startService = () => createCatalogService({
    storage, session: testStorage().storage, loadBundled: async () => bundled, loadAliases: async () => ({})
  });
  const service = startService();
  await storage.set({ [KEYS.liveExams]: { term: "271", slots: {
    [editedSlot]: { was: ["Day 5", "T3"], now: ["Day 5", "T3"], own: ["Day 7", "T3"] },
    [editedDetails]: { was: ["Day 3", "T2"], now: ["Day 3", "T2"], own: ["Day 6", "T1"] },
    [differentFromCatalog]: { was: ["Day 1", "T3"], now: ["Day 2", "T2"], own: ["Day 4", "T1"] }
  } } });
  assert.equal(Object.keys(state[KEYS.liveExams].slots).length, 3);
  const before = writes.length;
  assert.equal((await service.handle({ type: MESSAGES.useCatalogSlot, code: differentFromCatalog })).ok, false);
  assert.equal(writes.length, before, "a UCAM slot that differs from the catalog cannot be cleared this way");

  for (const code of [editedSlot, editedDetails]) {
    const start = writes.length;
    assert.deepEqual(await service.handle({ type: MESSAGES.useCatalogSlot, code }), { ok: true });
    const [write] = writes.slice(start);
    assert.equal(writes.length, start + 1);
    assert.ok(!Object.hasOwn(write[KEYS.liveExams].slots, code));
    assert.ok(!Object.hasOwn(write[KEYS.userCourses][code] ?? {}, "examDay"));
    assert.ok(!Object.hasOwn(write[KEYS.userCourses][code] ?? {}, "examSlot"));
    assert.deepEqual(examPair(write[KEYS.courses][code]), examPair(bundled[code]));
  }
  assert.ok(!Object.hasOwn(state[KEYS.userCourses], editedSlot), "slot-only edits disappear completely");
  assert.deepEqual(state[KEYS.userCourses][editedDetails], details);

  const restarted = startService();
  assert.deepEqual(await restarted.rebuild(), { ok: true });
  const layers = catalogLayers(bundled, state);
  assert.deepEqual(Object.keys(layers.live.slots), [differentFromCatalog]);
  assert.deepEqual(myChanges(layers).edited, [editedDetails, differentFromCatalog]);
  const catalog = mergeLayers(layers);
  assert.deepEqual(examPair(catalog[editedSlot]), ["Day 5", "T3"]);
  assert.deepEqual(examPair(catalog[editedDetails]), ["Day 3", "T2"]);
  assert.deepEqual(catalog[editedDetails], { ...bundled[editedDetails], ...details });
});

test("Check now commits new catalog slots and resolves matching older overrides", async () => {
  const code = "CSE 3421", second = "CSE 2213", untouched = "CSE 3313";
  const bundled = {
    [code]: { name: "Software Engineering", credits: 3, examDay: "Day 5", examSlot: "T3" },
    [second]: { name: "Discrete Mathematics", credits: 3, examDay: "Day 3", examSlot: "T2" },
    [untouched]: { name: "Computer Architecture", examDay: "Day 1", examSlot: "T3" }
  };
  const { send, remote, state, writes, service } = testService({
    userCourses: {
      [code]: { ...bundled[code], examDay: "Day 7" },
      [second]: { name: "My Discrete Mathematics", examDay: "Day 6", examSlot: "T1" },
      [untouched]: { ...bundled[untouched], examDay: "Day 2" }
    },
    liveExams: { term: "271", slots: { [code]: { was: ["Day 5", "T3"], now: ["Day 5", "T3"], own: ["Day 7", "T3"] } } }
  }, { bundled });
  await remote.publish({ ...bundled, [second]: { ...bundled[second], examDay: "Day 4" } });
  assert.equal((await send({ type: MESSAGES.checkForUpdates })).ok, true);
  const catalogWrites = writes.filter(write => Object.hasOwn(write, KEYS.remoteCourses));
  assert.equal(catalogWrites.length, 1);
  assert.equal(catalogWrites[0].liveExams, null);
  assert.deepEqual(catalogWrites[0].userCourses, {
    [second]: { name: "My Discrete Mathematics" }, [untouched]: { ...bundled[untouched], examDay: "Day 2" }
  });
  assert.deepEqual(examPair(catalogWrites[0].courses[code]), ["Day 5", "T3"]);
  assert.deepEqual(examPair(catalogWrites[0].courses[second]), ["Day 4", "T2"]);
  await service.rebuild();
  const layers = catalogLayers(bundled, state);
  assert.deepEqual(pendingExamOverrides(layers.live).slots, {});
  assert.deepEqual(examPair(state.courses[untouched]), ["Day 2", "T3"]);
  assert.deepEqual(examPair(state.courses[code]), ["Day 5", "T3"]);
  await send({ type: MESSAGES.undoUpdate });
  assert.equal(state.userCourses[code].examDay, "Day 7", "the catalog undo can bring back the previous edit");
  assert.deepEqual(examPair(state.courses[second]), ["Day 6", "T1"]);
});

test("Exams resolves an already active UCAM slot and keeps other edits in the same write", async () => {
  const code = "CSE 3421";
  const bundled = { [code]: { name: "Software Engineering", credits: 3, examDay: "Day 5", examSlot: "T3" } };
  const { service, send, state, writes } = testService({
    userCourses: { [code]: { ...bundled[code], name: "My Software Engineering", examDay: "Day 7" } },
    liveExams: { term: "271", slots: { [code]: { was: ["Day 5", "T3"], now: ["Day 5", "T3"], own: ["Day 7", "T3"] } } }
  }, { bundled });
  const changes = slotChanges([[code, ["Day 5", "T3"]]], await service.readLayers());
  assert.deepEqual(changes, [{ code, now: ["Day 5", "T3"], own: true }]);
  assert.deepEqual(await send({ type: MESSAGES.saveExamSlots, term: "271", changes }), { ok: true, codes: [code] });
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].userCourses, { [code]: { name: "My Software Engineering", credits: 3 } });
  assert.equal(writes[0].liveExams, null);
  assert.deepEqual(examPair(writes[0].courses[code]), ["Day 5", "T3"]);
  await service.rebuild();
  assert.deepEqual(examPair(state.courses[code]), ["Day 5", "T3"]);
  assert.equal(state.courses[code].name, "My Software Engineering");
});
