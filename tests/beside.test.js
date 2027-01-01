import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { importFacts, programFacts, programParts, savedNow } from "../src/shared/beside.js";
import { cleanRecords } from "../src/shared/course-records.js";
import { cleanPrograms } from "../src/shared/curriculum.js";
import { cleanAcademicRecord } from "../src/shared/record.js";

const catalog = { "CSE 1111": { name: "Structured Programming", credits: 3 }, "CSE 1112": { name: "Structured Programming Lab", credits: 1 } };
const meeting = day => ({ day, start: 510, end: 590, room: "305" });
const nothing = { records: cleanRecords(null), plan: { term: "", order: [], courses: {} }, record: cleanAcademicRecord(null), states: {}, completed: 0, program: null, catalog };
const saved = (kind, data = {}) => savedNow(kind, { ...nothing, ...data });

test("beside a form: says so when nothing is saved", () => {
  for (const kind of ["classes", "plan", "results"]) {
    const { text, rows } = saved(kind);
    assert.match(text, /^No (.+ saved yet|courses planned)\.$/);
    assert.deepEqual(rows, []);
  }
});

test("beside a form: the saved classes with their section and days", () => {
  const records = { term: "263", importedAt: new Date(2026, 11, 20, 9).getTime(), order: ["CSE 1111", "XYZ 1000"],
    courses: { "CSE 1111": { section: "B", meetings: [meeting("Sat"), meeting("Tue"), meeting("Sat")] }, "XYZ 1000": { section: "", title: "Named by UCAM", meetings: [] } } };
  assert.deepEqual(saved("classes", { records }), { text: "Fall 2026, saved on 20 Dec", rows: [
    { code: "CSE 1111", status: ["Section B"], text: "Structured Programming", meta: "Sat, Tue" },
    { code: "XYZ 1000", status: [""], text: "Named by UCAM", meta: "" }] });
  assert.equal(saved("classes", { records: { ...records, importedAt: 0 } }).text, "Fall 2026", "courses added by hand have no date");
});

test("beside a form: the plan with its credits, and results only as counts", () => {
  const plan = saved("plan", { plan: { term: "271", order: ["CSE 1111", "CSE 1112"], courses: {} } });
  assert.match(plan.text, /, 2 courses, 4 credits$/);
  assert.deepEqual(plan.rows.map(({ code, credits }) => [code, credits]).sort(), [["CSE 1111", 3], ["CSE 1112", 1]]);
  const record = cleanAcademicRecord({ marked: ["CSE 1111"] });
  const results = saved("results", { record, states: { "CSE 1111": { state: "done", marked: true, credits: 3 }, "CSE 1112": { state: "failed", credits: 1 } }, completed: 3 });
  assert.equal(results.text, "3 credits completed");
  assert.deepEqual(results.rows, [{ title: "Completed", meta: "1 course" }, { title: "Failed", meta: "1 course" }]);
});

test("the facts of a program leave out what is not known", () => {
  const program = { curriculum: "Spring 2023 onward", credits: 60, plan: [["A 1"], ["A 2"]], termName: "semester", majors: { word: "Concentration", items: { a: "A", b: "B" } },
    categories: [{ name: "Core", credits: 18 }, { name: "Electives", credits: 3, choose: 1 }, { name: "Bridging", courses: ["A 3"] }] };
  assert.deepEqual(programFacts(program, { term: "271", courses: ["A 1"] }), [["Curriculum", "Spring 2023 onward"], ["Credits", "60"], ["Duration", "2 semesters"],
    ["Concentrations", "2"], ["Offered in Spring 2027", "1 course"]]);
  assert.deepEqual(programFacts({ curriculum: "2023", categories: [] }), [["Curriculum", "2023"]]);
  assert.deepEqual(programParts(program), [{ name: "Core", text: "18 credits" }, { name: "Electives", text: "3 credits, 1 course to choose" }, { name: "Bridging", text: "" }]);
});

test("every program has facts, and a page of UIU they come from", () => {
  const programs = cleanPrograms(JSON.parse(readFileSync(new URL("../data/programs.json", import.meta.url), "utf8")));
  for (const [name, program] of Object.entries(programs)) {
    assert.ok(programFacts(program).length >= 1, name);
    assert.match(program.source, /^https:\/\//, name);
  }
});

test("beside a review: where it comes from and what is saved now", () => {
  const exams = { kind: "", savedAt: 0, exams: [] };
  const facts = (kind, source, data = {}) => importFacts(kind, source, { ...nothing, exams, ...data }).map(([, value]) => value);
  assert.deepEqual(facts("classes", "pdf"), ["Registration PDF", "No classes saved yet", "You can undo it"]);
  assert.deepEqual(facts("results", "paste").slice(0, 1), ["Copied text"]);
  assert.deepEqual(facts("exams", "ucam").slice(0, 2), ["UIU’s exam site", "No exams saved yet"]);
  assert.equal(facts("exams", "ucam", { exams: { kind: "final", savedAt: new Date(2026, 11, 20, 9).getTime(), exams: [{ code: "CSE 1111", date: "2027-01-16" }, { code: "MATH 1151", date: "2027-01-17" }] } })[1], "2 final exams, saved on 20 Dec");
});
