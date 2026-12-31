import assert from "node:assert/strict";
import test from "node:test";
import { gradeAverages, gradePoint } from "../src/shared/grading.js";
import { cleanAcademicRecord, courseStates } from "../src/shared/record.js";

test("grade points prefer UCAM and exclude ungraded, waived, running and dropped courses", () => {
  assert.equal(gradePoint({ grade: "B+" }), 3.33);
  assert.equal(gradePoint({ grade: "B+", point: 3.35 }), 3.35);
  assert.equal(gradePoint({ grade: "F" }), 0);
  for (const attempt of [{ grade: "I", point: 0 }, { grade: "W", point: 0 }, { grade: "", point: 4 },
    { grade: "A", status: "running" }, { grade: "A", status: "waived" }, { grade: "A", status: "dropped" }]) assert.equal(gradePoint(attempt), null);
});

test("estimated term and cumulative averages are credit-weighted and use graded retakes correctly", () => {
  const states = courseStates(cleanAcademicRecord({ attempts: [
    { code: "CSE 1111", term: "262", grade: "F", credits: 3 },
    { code: "CSE 1112", term: "262", grade: "A", credits: 1 },
    { code: "CSE 1111", term: "273", grade: "B+", credits: 3 },
    { code: "CSE 1111", term: "281", status: "running", credits: 3 }
  ] }));
  const estimate = gradeAverages(states);
  assert.equal(estimate.terms.get("262").gpa, 1);
  assert.equal(estimate.terms.get("273").gpa, 3.33);
  assert.equal(estimate.terms.has("281"), false);
  assert.equal(estimate.cgpa.toFixed(2), "3.50");
  assert.equal(estimate.estimated, true);
  assert.equal(gradeAverages(states, { cgpa: 0 }).cgpa, 0);
  assert.equal(gradeAverages(states, { cgpa: 3.42 }).estimated, false);
});
