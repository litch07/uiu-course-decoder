import assert from "node:assert/strict";
import test from "node:test";
import { createCatalogService } from "../src/background/catalog-service.js";
import { canUseCatalogSlot, catalogLayers, examPair, mergeLayers, slotsToReview } from "../src/shared/catalog.js";
import { myChanges } from "../src/shared/catalog-page.js";
import { banner, cleanNotice } from "../src/shared/data-feed.js";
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

const A = "CSE 3421", B = "CSE 2213", C = "CSE 3313";
const bundled = {
  [A]: { name: "Software Engineering", credits: 3, examDay: "Day 5", examSlot: "T3" },
  [B]: { name: "Discrete Mathematics", credits: 3, examDay: "Day 3", examSlot: "T2" },
  [C]: { name: "Computer Architecture", examDay: "Day 1", examSlot: "T3" }
};
const edits = { [B]: { name: "My Discrete Mathematics", examDay: "Day 6", examSlot: "T1" }, [C]: { ...bundled[C], examDay: "Day 2" } };
const moved = { ...bundled, [B]: { ...bundled[B], examDay: "Day 4" } };
const check = { type: MESSAGES.checkForUpdates };

for (const [name, run] of [["Check now", ({ send }) => send(check)], ["the update in the background", ({ updates }) => updates.check()]]) {
  test(`${name} keeps an exam slot the student set and asks about the new one`, async () => {
    const box = testService({ userCourses: edits }, { bundled });
    await box.remote.publish(moved);
    assert.deepEqual(await run(box), { ok: true, changed: 1, waiting: 1 });
    const { state, service } = box;
    assert.deepEqual(state.userCourses, edits, "no edit is cleared");
    assert.deepEqual(examPair(state.courses[B]), ["Day 6", "T1"]);
    assert.deepEqual(state.slotReviews, { [B]: ["Day 4", "T2"] }, "not the course whose catalog slot is the same");
    assert.deepEqual(slotsToReview(catalogLayers(bundled, state), state.slotReviews), [{ code: B, own: ["Day 6", "T1"], published: ["Day 4", "T2"] }]);
    assert.deepEqual(banner(cleanNotice(state.updateNotice)), { kind: "slots", unseen: true,
      text: "The catalog has another exam slot than you set for CSE 2213. Yours stays until you choose." });
    await service.rebuild();
    assert.deepEqual([state.userCourses, state.slotReviews], [edits, { [B]: ["Day 4", "T2"] }], "it still waits after a restart");
  });
}

test("the student takes the catalog's slot, and only that", async () => {
  const { send, remote, state } = testService({ userCourses: edits }, { bundled });
  await remote.publish(moved);
  await send(check);
  assert.equal((await send({ type: MESSAGES.useCatalogSlot, code: B })).ok, false, "not without the slot they saw");
  assert.equal((await send({ type: MESSAGES.useCatalogSlot, code: B, published: ["Day 1", "T1"] })).ok, false);
  assert.deepEqual(await send({ type: MESSAGES.useCatalogSlot, code: B, published: ["Day 4", "T2"] }), { ok: true });
  assert.deepEqual(state.userCourses, { [B]: { name: "My Discrete Mathematics" }, [C]: edits[C] });
  assert.deepEqual(examPair(state.courses[B]), ["Day 4", "T2"]);
  assert.deepEqual([state.slotReviews, banner(cleanNotice(state.updateNotice))], [null, null]);
});

test("the student keeps their own slot, until the catalog changes once more", async () => {
  const { send, remote, state } = testService({ userCourses: edits }, { bundled });
  await remote.publish(moved);
  await send(check);
  assert.deepEqual(await send({ type: MESSAGES.keepOwnSlot, code: B }), { ok: true });
  assert.deepEqual([state.userCourses, state.slotReviews, banner(cleanNotice(state.updateNotice))], [edits, null, null]);
  await remote.publish({ ...moved, [A]: { ...moved[A], credits: 4 } });
  await send(check);
  assert.equal(state.slotReviews, null, "another change does not ask again");
  await remote.publish({ ...moved, [B]: { ...moved[B], examDay: "Day 7" } });
  await send(check);
  assert.deepEqual(state.slotReviews, { [B]: ["Day 7", "T2"] });
  await send({ type: MESSAGES.undoUpdate });
  assert.deepEqual([state.userCourses, state.slotReviews], [edits, null], "nothing waits once the update is undone");
});

test("a UCAM slot chosen over an edit stays in use when the catalog agrees with it, and the edit stays too", async () => {
  const userCourses = { [A]: { ...bundled[A], examDay: "Day 7" } };
  const { send, remote, state, service } = testService({ userCourses,
    liveExams: { term: "271", slots: { [A]: { was: ["Day 5", "T3"], now: ["Day 2", "T3"], own: ["Day 7", "T3"] } } } }, { bundled });
  await remote.publish({ ...bundled, [A]: { ...bundled[A], examDay: "Day 2" } });
  assert.deepEqual(await send(check), { ok: true, changed: 1 });
  assert.deepEqual([state.userCourses, examPair(state.courses[A]), state.slotReviews], [userCourses, ["Day 2", "T3"], null]);
  assert.equal(canUseCatalogSlot(await service.readLayers(), A), true, "Course data offers to drop the edit");
});

test("prerequisites that give way after an update of the extension are named on Home", async () => {
  const { service, state } = testService({ userCourses: { [A]: { ...bundled[A], prerequisites: [B] } } },
    { bundled: { ...bundled, [B]: { ...bundled[B], prerequisites: [A] } } });
  await service.rebuild();
  assert.match(banner(cleanNotice(state.updateNotice)).text, /^CSE 3421: your own prerequisites would now lead back/);
  state.updateNotice = null;
  await service.rebuild();
  assert.equal(state.updateNotice, null, "only once");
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
