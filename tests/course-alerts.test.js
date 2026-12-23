import assert from "node:assert/strict";
import test from "node:test";
import { courseAlerts } from "../src/shared/course-alerts.js";

const course = (key, examDay = "", examSlot = "", prerequisites = [], prerequisiteNote = "") => ({ key, examDay, examSlot, prerequisites, prerequisiteNote });
const algorithms = course("CSE 2217", "Day 5", "T3", ["CSE 2215"]);
const taken = [algorithms, course("CSE 3521", "Day 5", "T3"), course("CSE 3411", "Day 5", "T1"), course("MATH 2183", "Day 2", "T3"), course("CSE 2218", "In-Class")];
const studied = (states, credits = 40) => ({ credits, states: Object.fromEntries(Object.entries(states).map(([code, state]) => [code, { state }])) });

test("alerts: names exam clashes with the other courses taken", () => {
  assert.deepEqual(courseAlerts(algorithms, taken, null), [{ kind: "clash", text: "Exam clash with CSE 3521 (Day 5, Slot T3)" }], "not the exam in another slot");
  assert.deepEqual(courseAlerts(course("CSE 2218", "In-Class"), taken, null), [], "in-class exams never clash");
  assert.deepEqual(courseAlerts(course("CSE 9999"), [course("CSE 9998")], null), [], "unknown exam days say nothing");
  assert.deepEqual(courseAlerts(course("CSE 1", "Day 5"), [course("CSE 2", "Day 5")], null), [], "an unknown slot is no clash");
  assert.deepEqual(courseAlerts(course("CSE 1", "Day 5", "T3"), [...taken, taken[0]], null)[0].text, "Exam clash with CSE 2217, CSE 3521 (Day 5, Slot T3)", "each course once");
});

test("alerts: names prerequisites only when results are loaded", () => {
  const alerts = states => courseAlerts(algorithms, [], studied(states));
  assert.deepEqual(courseAlerts(algorithms, [], null), []);
  assert.deepEqual(alerts({}), [{ kind: "locked", text: "Needs CSE 2215." }]);
  assert.deepEqual(alerts({ "CSE 2215": "running" }), [{ kind: "after", text: "You can take it after you pass CSE 2215." }]);
  assert.deepEqual(alerts({ "CSE 2215": "done" }), []);
  assert.deepEqual(alerts({ "CSE 2215": "done", "CSE 2217": "failed" }), [{ kind: "info", text: "Failed before" }]);
  assert.deepEqual(alerts({ "CSE 2215": "done", "CSE 2217": "withdrawn" }), [{ kind: "info", text: "Withdrawn before" }]);
  assert.deepEqual(alerts({ "CSE 2217": "done" }), [{ kind: "info", text: "Done" }]);
  assert.deepEqual(courseAlerts(course("CSE 4000A", "", "", [], "Minimum 85 credits"), [], studied({})).map(({ kind }) => kind), ["locked"]);
  assert.deepEqual(courseAlerts(algorithms, taken, studied({})).map(({ kind }) => kind), ["clash", "locked"]);
});
