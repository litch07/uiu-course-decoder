import assert from "node:assert/strict";
import test from "node:test";
import { combinedCheckText } from "../src/shared/catalog-page.js";

test("Course data reports feed and UCAM check outcomes independently", () => {
  const feed = { changed: 0, calendar: false };
  const exams = { read: 2, failed: 0, changes: [] };
  assert.equal(combinedCheckText({ feed, exams }), "Course data, calendar, and UCAM exam slots are up to date.");
  assert.equal(combinedCheckText({ feed, exams: null }),
    "Course data and calendar are up to date. Couldn’t check UCAM exam slots right now.");
  assert.equal(combinedCheckText({ feed, exams: { ...exams, read: 0 } }),
    "Course data and calendar are up to date. UCAM had no current exam routines to compare.");
  assert.equal(combinedCheckText({ feed: null, exams: { ...exams, read: 1, failed: 1, changes: [{}, {}] } }),
    "Couldn’t finish checking the published data. 2 UCAM exam slots to review. Some UCAM exam routines couldn’t be checked.");
  assert.equal(combinedCheckText({ feed: { changed: 2 }, exams, applied: 1 }),
    "2 courses updated. 1 UCAM exam slot updated.");
});
