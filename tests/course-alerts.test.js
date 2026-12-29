import assert from "node:assert/strict";
import test from "node:test";
import { alertSummary, courseAlerts } from "../src/shared/course-alerts.js";

const course = (key, examDay = "", examSlot = "", prerequisites = [], prerequisiteNote = "") => ({ key, examDay, examSlot, prerequisites, prerequisiteNote });
const algorithms = course("CSE 2217", "Day 5", "T3", ["CSE 2215"]);
const taken = [algorithms, course("CSE 3521", "Day 5", "T3"), course("CSE 3411", "Day 5", "T1"), course("MATH 2183", "Day 2", "T3"), course("CSE 2218", "In-Class")];
const studied = (states, credits = 40) => ({ credits, states: Object.fromEntries(Object.entries(states).map(([code, state]) => [code, { state }])) });

test("alerts: names exam clashes with the other courses taken", () => {
  assert.deepEqual(courseAlerts(algorithms, taken, null), [{ kind: "clash", text: "Exam clash with CSE 3521", codes: ["CSE 3521"] }], "not the exam in another slot");
  assert.deepEqual(courseAlerts(course("CSE 2218", "In-Class"), taken, null), [], "in-class exams never clash");
  assert.deepEqual(courseAlerts(course("CSE 9999"), [course("CSE 9998")], null), [], "unknown exam days say nothing");
  assert.deepEqual(courseAlerts(course("CSE 1", "Day 5"), [course("CSE 2", "Day 5")], null), [], "an unknown slot is no clash");
  assert.deepEqual(courseAlerts(course("CSE 1", "Day 5", "T3"), [...taken, taken[0]], null)[0].text, "Exam clash with CSE 2217 and CSE 3521", "each course once");
});

test("alerts: names prerequisites only when results are loaded", () => {
  const alerts = states => courseAlerts(algorithms, [], studied(states));
  assert.deepEqual(courseAlerts(algorithms, [], null), []);
  assert.deepEqual(alerts({}), [{ kind: "missing", text: "Missing prerequisite: CSE 2215" }]);
  assert.deepEqual(alerts({ "CSE 2215": "running" }), [{ kind: "after", text: "Prerequisite running: CSE 2215" }]);
  assert.deepEqual(alerts({ "CSE 2215": "done" }), []);
  assert.deepEqual(alerts({ "CSE 2215": "done", "CSE 2217": "failed" }), [{ kind: "info", text: "Taken before, not passed" }]);
  assert.deepEqual(alerts({ "CSE 2215": "done", "CSE 2217": "withdrawn" }), [{ kind: "info", text: "Taken before, not passed" }]);
  assert.deepEqual(alerts({ "CSE 2217": "done" }), [{ kind: "info", text: "Already completed" }]);
  assert.deepEqual(courseAlerts(course("CSE 4000A", "", "", [], "Minimum 85 credits"), [], studied({})), [{ kind: "missing", text: "Requires 85 completed credits" }]);
  assert.deepEqual(courseAlerts(algorithms, taken, studied({})).map(({ kind }) => kind), ["clash", "missing"]);
});

test("alerts: a running course has a tag, or a line when it has none", () => {
  const running = studied({ "CSE 2217": "running" });
  assert.deepEqual(courseAlerts(algorithms, [], running, true), []);
  assert.deepEqual(courseAlerts(algorithms, [], running), [{ kind: "info", text: "Running" }]);
});

test("alerts: the strip counts a clash once and names what was compared", () => {
  const list = Object.fromEntries([algorithms, taken[1], course("CSE 3313", "Day 1", "T1", ["CSE 9999"])].map(item => [item.key, courseAlerts(item, taken, studied({ "CSE 2215": "done" }))]));
  const all = { comparesExams: true, hasResults: true };
  assert.equal(alertSummary(list, all), "1 exam clash, 1 missing prerequisite");
  assert.equal(alertSummary({ "CSE 1": [] }, all), "No exam clash or missing prerequisite");
  assert.equal(alertSummary({}, { comparesExams: true, hasResults: false }), "No exam clash");
  assert.equal(alertSummary({}, { comparesExams: false, hasResults: false }), "");
});

test("an alert names a course first and its code after it", () => {
  const names = { "CSE 3521": "Database Management Systems", "CSE 2215": "Data Structure and Algorithms I" };
  const lines = courseAlerts(algorithms, taken, studied({}), false, code => names[code] ?? "").map(({ text }) => text);
  assert.deepEqual(lines, ["Exam clash with Database Management Systems (CSE 3521)", "Missing prerequisite: Data Structure and Algorithms I (CSE 2215)"]);
});
