import assert from "node:assert/strict";
import test from "node:test";
import { changeCount, importDiff, resetPlan, resetResult, updateDiff } from "../src/shared/review.js";

const current = {
  "CSE 1111": { name: "Structured Programming", examDay: "Day 4", examSlot: "T2", prerequisites: ["None"], credits: 3 },
  "CSE 2215": {
    name: "Data Structures", prerequisites: ["CSE 1111"], credits: 3,
    prerequisiteVariants: { "BSDS-233": ["CSE 1111"] }
  }
};

test("sorts an import into added, updated and unchanged courses", () => {
  const diff = importDiff({
    "cse 3411": { name: "System Analysis", prerequisites: ["CSE 2215"] },
    "CSE 1111": { ...current["CSE 1111"] },
    "CSE 2215": "Data Structures and Algorithms I"
  }, current);
  assert.deepEqual(diff.toAdd.map(item => item.code), ["CSE 3411"]);
  assert.deepEqual(diff.unchanged.map(item => item.code), ["CSE 1111"]);
  assert.equal(diff.toUpdate.length, 1);
  const [update] = diff.toUpdate;
  assert.equal(update.isNameOnly, true);
  assert.equal(update.incoming.name, "Data Structures and Algorithms I");
  assert.deepEqual(update.incoming.prerequisites, ["CSE 1111"], "a name-only entry keeps the existing details");
  assert.deepEqual(update.incoming.prerequisiteVariants, current["CSE 2215"].prerequisiteVariants);
  assert.deepEqual(update.changes.map(change => change.field), ["Course name"]);
  assert.equal(changeCount(diff), 2);
});

test("keeps program rules only while the default prerequisites stay the same", () => {
  const same = importDiff({ "CSE 2215": { name: "Data Structures", prerequisites: ["CSE 1111"], credits: 3 } }, current);
  assert.equal(same.toUpdate.length, 0);
  const changed = importDiff({ "CSE 2215": { name: "Data Structures", prerequisites: ["None"], credits: 3 } }, current);
  assert.equal(changed.toUpdate.length, 1);
  assert.equal(changed.toUpdate[0].incoming.prerequisiteVariants, undefined);
});

test("reports invalid and repeated entries without blocking the rest", () => {
  const diff = importDiff({ "not a code": { name: "X" }, "CSE 3000": { name: "" }, "CSE 3412": "Lab", "cse 3412": "Lab again" }, current);
  assert.deepEqual(diff.toAdd.map(item => item.code), ["CSE 3412"]);
  assert.equal(diff.errors.length, 3);
  assert.ok(diff.errors.some(error => /more than once/.test(error.reason)));
});

test("blocks an import that creates a prerequisite cycle", () => {
  const diff = importDiff({ "CSE 1111": { name: "Structured Programming", prerequisites: ["CSE 2215"] } }, current);
  assert.equal(diff.blocked, true);
  assert.deepEqual(diff.toAdd, []);
  assert.deepEqual(diff.toUpdate, []);
  assert.deepEqual(diff.errors, [{ code: "CSE 1111", reason: "Circular prerequisites: CSE 1111 requires CSE 2215, which requires CSE 1111." }]);
});

test("lists what a shared catalog update adds, changes and removes", () => {
  const previous = { "CSE 1111": current["CSE 1111"], "CSE 9001": { name: "Old elective" } };
  const next = { "CSE 1111": { ...current["CSE 1111"], examDay: "Day 5" }, "CSE 9002": { name: "New elective" } };
  const diff = updateDiff(previous, next);
  assert.deepEqual(diff.toAdd.map(item => item.code), ["CSE 9002"]);
  assert.deepEqual(diff.toUpdate.map(item => item.code), ["CSE 1111"]);
  assert.deepEqual(diff.toRemove.map(item => item.code), ["CSE 9001"]);
  assert.equal(changeCount(diff), 3);
});

test("a reset undoes edits to shared courses and restores removed ones", () => {
  const layers = {
    shared: current,
    user: {
      "CSE 1111": { ...current["CSE 1111"], examDay: "Day 6" },
      "CSE 7777": { name: "My own course" }
    },
    trash: ["CSE 2215"],
    deleted: ["CSE 8888"]
  };
  const plan = resetPlan(layers);
  assert.deepEqual(plan.revertedCodes, ["CSE 1111"]);
  assert.deepEqual(plan.restoredCodes, ["CSE 2215"]);
  assert.deepEqual(plan.revertedDetails, { "CSE 1111": ["Tentative exam"] });
  assert.equal(plan.count, 2);
  assert.equal(changeCount(plan.diff), 2);
  assert.equal(typeof plan.revision, "string");
  assert.deepEqual(resetResult(plan), { count: 2, groups: [
    { key: "reverted", title: "Edits undone", courses: [{ code: "CSE 1111", note: "Changed back: Tentative exam" }] },
    { key: "restored", title: "Back in the catalog", courses: [{ code: "CSE 2215", note: "" }] }] });
  assert.deepEqual(resetResult({ ...plan, restoredCodes: [] }).groups.map(({ key }) => key), ["reverted"], "an empty group is left out");
});
