import assert from "node:assert/strict";
import test from "node:test";
import { courseFacts, courseLine, itemStatus } from "../src/shared/course-row.js";

test("the line below the name: code, credits and one more fact, without what is not known", () => {
  assert.equal(courseLine("CSE 3313", 3, "Next class"), "CSE 3313 · 3 credits · Next class");
  assert.equal(courseLine("CSE 1112", 1), "CSE 1112 · 1 credit");
  assert.equal(courseLine("XYZ 1000", null, "", "Ended"), "XYZ 1000 · Ended");
  assert.deepEqual(courseFacts(0, undefined), []);
});

test("the status of a class or exam", () => {
  assert.equal(itemStatus({ past: true, next: "" }), "Ended");
  assert.equal(itemStatus({ past: false, next: "Next" }), "Next");
  assert.equal(itemStatus({ past: false, next: "" }), "");
  assert.equal(itemStatus({ past: true, next: "" }, "Final exam"), "Final exam · Ended");
});
