// Importing results again when the student marked courses by hand: UCAM's record counts for what it has, and about the rest they are asked.
import assert from "node:assert/strict";
import test from "node:test";
import { cleanAcademicRecord, openMarks } from "../src/shared/record.js";
import { marksChoice, marksEnded } from "../src/shared/save-review.js";
import { testService } from "./helpers.js";

const courses = Object.fromEntries(["CSE 1111", "CSE 1112", "CSE 2233", "ENG 1013", "PHY 2105"].map(code => [code, { name: code, credits: 3 }]));
const aliases = { "CSI 121": "CSE 1111" };
const passed = (code, grade = "A") => ({ term: "243", code, title: "", credits: 3, grade, status: "" });
const profile = { program: "BSCSE-current", batch: "243", major: "" };
const saved = (marked, own = {}) => ({ source: "ucam", loadedAt: 1, program: "BSCSE", batch: "243", attempts: [passed("CSE 1112")], marked, ...own });

function setup(academicRecord) {
  return testService({ courses, studentProfile: profile, academicRecord }, { aliases: { codes: aliases }, now: () => 5 });
}

test("only marks that UCAM does not have are open, also under an old code", () => {
  const record = cleanAcademicRecord({ marked: ["CSE 1111", "CSE 2233"] });
  assert.deepEqual(openMarks(record, [passed("CSI 121")], courses, aliases), ["CSE 2233"]);
  assert.deepEqual(openMarks(cleanAcademicRecord(), [passed("CSI 121")], courses, aliases), []);
});

test("the review in the extension keeps the marks unless the student drops them", async () => {
  const { send, state } = setup(saved(["CSE 1111", "CSE 2233"], { markedGrades: { "CSE 2233": "B+" } }));
  const save = own => send({ type: "SAVE_RESULTS", source: "ucam", results: { attempts: [passed("CSI 121")] }, ...own });
  const { undo } = await save();
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades], [["CSE 2233"], { "CSE 2233": "B+" }]);
  await send({ type: "UNDO_SAVE", id: undo });
  assert.deepEqual(state.academicRecord.marked, ["CSE 1111", "CSE 2233"]);
  await save({ dropMarks: true });
  assert.deepEqual([state.academicRecord.marked, "markedGrades" in state.academicRecord], [[], false]);
  assert.equal(marksChoice(["CSE 2233", "ENG 1013"], { "CSE 2233": "B+" }).text, "You marked CSE 2233 (B+) and ENG 1013 as completed, but UCAM does not have them yet.");
  assert.equal(marksChoice([]), null);
});

test("the review names the marks that end because UCAM has the course with another result", () => {
  const saved = { marked: ["CSE 2233", "ENG 1013", "MATH 1151", "CSE 1111"], markedGrades: { "CSE 2233": "A", "MATH 1151": "B" } };
  const state = (name, grade) => ({ state: name, attempts: [{ term: "261", grade, status: name === "done" ? "passed" : "failed" }] });
  const states = { "CSE 2233": state("done", "B+"), "ENG 1013": state("failed", "F"), "MATH 1151": state("done", "B") };
  assert.equal(marksEnded(saved, ["CSE 1111"], states), "UCAM has results for CSE 2233 (you gave it A) and ENG 1013 now. Importing replaces your marks with them.");
  assert.equal(marksEnded({ marked: ["MATH 1151"], markedGrades: { "MATH 1151": "B" } }, [], states), "", "the same grade is nothing to ask about");
});
