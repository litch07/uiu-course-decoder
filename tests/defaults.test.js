import assert from "node:assert/strict";
import test from "node:test";
import { defaultSettings } from "../src/background/defaults.js";
import { DEFAULT_SITES } from "../src/shared/sites.js";

test("a new install starts with exams and prerequisites in the course card", () => {
  assert.deepEqual(defaultSettings({}, true), { mode: "highlight", allowedSites: [...DEFAULT_SITES], showExamInfo: true, showPrerequisites: true });
});

test("an update changes nothing the student has", () => {
  assert.deepEqual(defaultSettings({ mode: "inline", allowedSites: [] }, false), {});
  assert.deepEqual(defaultSettings({ mode: "inline", allowedSites: ["a.example"], showExamInfo: false }, true), { showPrerequisites: true });
});
