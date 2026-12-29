import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cleanOfferings, cleanPrograms } from "../src/shared/curriculum.js";
import { courseChecks, courseList, examDaysNote, myPlan, planExamDays, planExamNews, planStatus } from "../src/shared/plan-page.js";

const open = (more = {}) => ({ needs: [], running: [], minimum: 0, ...more });
const line = facts => { const [found = null] = courseChecks(facts); return found && [found.kind, found.text]; };

test("the most important thing about a course comes first", () => {
  const facts = { clash: ["CSE 3411"], own: { state: "failed" }, open: open({ needs: ["CSE 3521", "CSE 2217"], running: ["CSE 2215"] }), notIn: "Spring 2027" };
  assert.deepEqual(line(facts), ["danger", "Exam clash with CSE 3411"]);
  assert.deepEqual(line({ ...facts, clash: [] }), ["danger", "Missing prerequisites: CSE 3521 and CSE 2217"]);
  assert.deepEqual(line({ ...facts, clash: [], open: open({ running: ["CSE 2215"] }) }), ["warning", "Not in the Spring 2027 course offering"]);
  assert.deepEqual(line({ ...facts, clash: [], open: open({ running: ["CSE 2215"] }), notIn: "" }), ["", "Prerequisite running: CSE 2215"]);
  assert.deepEqual(line({ own: { state: "failed" }, open: open() }), ["", "Failed before"]);
  assert.equal(line({ open: open() }), null);
  assert.equal(line({}), null, "nothing is saved, so nothing is claimed");
});

test("missing credits are named, with or without missing courses", () => {
  assert.deepEqual(line({ open: open({ minimum: 100 }) }), ["danger", "Requires 100 completed credits"]);
  assert.deepEqual(line({ open: open({ needs: ["CSE 3411"], minimum: 100 }) }), ["danger", "Missing prerequisite: CSE 3411. Requires 100 completed credits"]);
});

test("a course that is done or running never asks for its prerequisites", () => {
  const locked = open({ needs: ["CSE 1111"] });
  assert.deepEqual(line({ own: { state: "done" }, open: locked }), ["", "Already completed"]);
  assert.deepEqual(line({ own: { state: "done", retaking: true }, open: locked }), ["", "Completed, retaking"]);
  assert.deepEqual(line({ own: { state: "running" }, open: locked }), ["", "Running now"]);
});

test("the plan page says everything to check, and Prerequisites met only when nothing is missing", () => {
  const texts = facts => courseChecks(facts).map(({ kind, text }) => [kind, text]);
  const can = { kind: "open", more: false };
  assert.deepEqual(texts({ sameDay: ["CSE 2217"], open: open({ needs: ["CSE 3521"] }), status: { kind: "locked", more: false } }),
    [["danger", "Missing prerequisite: CSE 3521"], ["warning", "Same exam day as CSE 2217"]]);
  assert.deepEqual(texts({ open: open(), status: can }), [["success", "Prerequisites met"]]);
  assert.deepEqual(texts({ own: { state: "failed" }, open: open(), status: can }), [["success", "Prerequisites met"], ["", "Failed before"]]);
  assert.deepEqual(texts({ open: open(), status: { kind: "open", more: true } }), [["success", "Prerequisites met"], ["", "Check additional requirements"]]);
  assert.deepEqual(texts({ open: open(), status: { kind: "unknown", more: false } }), [["", "No prerequisites listed"]]);
  assert.deepEqual(texts({ open: open({ running: ["CSE 2215"] }), status: { kind: "after", more: false } }), [["", "Prerequisite running: CSE 2215"]]);
  assert.deepEqual(texts({ own: { state: "done" }, open: open(), status: { kind: "done", more: false } }), [["", "Already completed"]]);
  assert.deepEqual(texts({}), [], "nothing is saved, so nothing is claimed");
});

const catalog = {
  "CSE 3411": { name: "System Analysis", credits: 3, examDay: "Day 5", examSlot: "T1" }, "CSE 2217": { name: "Algorithms", credits: 3, examDay: "Day 5", examSlot: "T2" },
  "CSE 2218": { name: "Lab", credits: 1, examDay: "In-Class" }, "ACT 1021": { name: "Accounting", examDay: "Day 1", examSlot: "T1" }
};

test("My plan stands in the order of the usual exams, with its credits", () => {
  const { count, note, rows } = myPlan(["CSE 2218", "CSE 2217", "CSE 3411"], catalog, { "CSE 2217": { taken: true } });
  assert.deepEqual([count, note], ["3 courses, 7 credits", ""]);
  assert.deepEqual(rows.map(({ code, credits, taken }) => [code, credits, taken]),
    [["CSE 3411", 3, false], ["CSE 2217", 3, true], ["CSE 2218", 1, false]]);
  assert.deepEqual(rows.map(({ exam }) => exam), ["Day 5, Slot T1", "Day 5, Slot T2", "No central exam"], "the advising sheet prints them");
});

test("a course outside the catalog keeps UCAM's name and credits, and missing credits are not hidden", () => {
  const { count, note, rows } = myPlan(["XYZ 1", "ACT 1021"], catalog, { "XYZ 1": { title: "From UCAM", credits: 1.5 } });
  assert.deepEqual([count, note], ["2 courses, 1.5 credits", "The credits of 1 course are not listed."]);
  const other = rows.find(({ code }) => code === "XYZ 1");
  assert.deepEqual([other.name, other.credits, other.exam, other.known], ["From UCAM", 1.5, "", false]);
  assert.deepEqual(myPlan([], catalog, {}), { count: "", note: "", rows: [] });
});

test("the exam days of the plan, with every day UIU uses and the courses on none of them", () => {
  const days = planExamDays(["CSE 2217", "CSE 3411", "CSE 2218", "XYZ 1"], catalog);
  assert.deepEqual(days.map(({ day }) => day), ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"]);
  assert.deepEqual(days[4].exams, [{ code: "CSE 3411", slot: "T1" }, { code: "CSE 2217", slot: "T2" }]);
  assert.equal(planExamDays(["A 1"], { "A 1": { name: "Late", examDay: "Day 9" } }).length, 9);
  assert.equal(examDaysNote(["CSE 2217", "CSE 2218", "XYZ 1"], catalog), "XYZ 1 has no tentative exam time. CSE 2218 has no central exam. UIU can still change the days.");
  assert.equal(examDaysNote(["CSE 2217"], catalog), "UIU can still change the days.");
});

test("a clash is a day with two courses in one slot", () => {
  const two = { "A 1": { name: "One", examDay: "Day 2", examSlot: "T1" }, "A 2": { name: "Two", examDay: "Day 2", examSlot: "T1" }, "A 3": { name: "Three", examDay: "Day 2" }, "A 4": { name: "Four", examDay: "Day 2" } };
  assert.equal(planExamDays(["A 1", "A 2"], two)[1].clash, true);
  assert.equal(planExamDays(["A 1", "A 3"], two)[1].clash, false);
  assert.equal(planExamDays(["A 3", "A 4"], two)[1].clash, false, "without slots nothing is known to clash");
});

test("the exam days speak of the worst thing first", () => {
  const more = { ...catalog, "A 1": { name: "One", examDay: "Day 5", examSlot: "T1" }, "A 2": { name: "Two", examDay: "Day 2", examSlot: "T3" }, "A 3": { name: "Three", examDay: "Day 2", examSlot: "T3" },
    "A 4": { name: "Four", examDay: "Day 2", examSlot: "T4" }, "A 5": { name: "Five", examDay: "Day 1", examSlot: "T2" } };
  const news = codes => { const { kind, title } = planExamNews(codes, more); return [kind, title]; };
  assert.deepEqual(news(["CSE 3411", "ACT 1021"]), ["", "Tentative exam days"]);
  assert.deepEqual(news(["CSE 3411", "CSE 2217"]), ["warning", "Two tentative exams on Day 5"]);
  assert.deepEqual(news(["CSE 3411", "CSE 2217", "A 1"]), ["danger", "Exam clash: CSE 3411 and A 1"]);
  assert.deepEqual(news(["A 2", "A 3", "A 4"]), ["danger", "Exam clash: A 2 and A 3"]);
  assert.deepEqual(news(["CSE 3411", "A 1", "A 2", "A 3"]), ["danger", "Exam clashes on days 2 and 5"]);
  assert.deepEqual(news(["CSE 3411", "CSE 2217", "ACT 1021", "A 5"]), ["warning", "Days 1 and 5 have more than one tentative exam"]);
  assert.deepEqual(planExamNews(["CSE 2218", "XYZ 1"], more), { kind: "", title: "", days: [] });
});

test("a planned course says at its end what is not in the exam days", () => {
  const lines = courseChecks({ clash: ["CSE 3411"], sameDay: ["CSE 2217"], own: { state: "failed" }, open: open({ needs: ["CSE 3521"] }), notIn: "Spring 2027" });
  assert.deepEqual(planStatus(lines).map(({ text }) => text), ["Missing prerequisite: CSE 3521", "Not in the Spring 2027 course offering", "Failed before"]);
  assert.deepEqual(planStatus(lines, true).map(({ text }) => text), ["Missing prerequisite: CSE 3521", "Not in the Spring 2027 course offering", "Taken in UCAM", "Failed before"]);
  assert.deepEqual(planStatus(courseChecks({ open: open(), status: { kind: "open", more: true } })), [{ kind: "", text: "Check additional requirements" }]);
  assert.deepEqual(planStatus(courseChecks({ open: open(), status: { kind: "unknown", more: false } })), []);
});

test("the courses to choose from are the department's list, or else the whole program, by trimester", () => {
  const program = { plan: [["CSE 2217"], ["CSE 3411", "@Electives"]], categories: [{ name: "Electives", choose: 1, courses: ["ACT 1021"] }] };
  const rows = list => list.rows.map(({ code, place }) => [code, place]);
  const offering = { term: "271", complete: true, courses: ["ACT 1021", "CSE 2218", "CSE 3411", "XYZ 1", "CSE 2217"] };
  const list = courseList(program, offering, "271", catalog);
  assert.deepEqual([list.offered, list.title, list.note], [true, "Offered in Spring 2027", "UIU can still change it."]);
  assert.deepEqual(rows(list), [["CSE 2217", "1"], ["CSE 3411", "2"], ["CSE 2218", ""], ["ACT 1021", "Elective"]], "only courses the catalog has");
  assert.equal(courseList(program, { ...offering, complete: false }, "271", catalog).note, "This list is not complete. UIU can still change it.");
  const other = courseList(program, offering, "272", catalog);
  assert.deepEqual([other.offered, other.title], [false, "Courses of your program"]);
  assert.deepEqual(rows(other), [["CSE 2217", "1"], ["CSE 3411", "2"], ["ACT 1021", "Elective"]]);

  const read = name => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));
  const [programs, offerings, courses] = [cleanPrograms(read("data/programs.json")), cleanOfferings(read("data/offerings.json")), read("courses.json")];
  for (const [key, value] of Object.entries(programs)) {
    const real = courseList(value, offerings[key], "271", courses.courses ?? courses);
    assert.ok(real.rows.length > 5, key);
    assert.equal(new Set(real.rows.map(({ code }) => code)).size, real.rows.length, key + " has no course twice");
  }
});
