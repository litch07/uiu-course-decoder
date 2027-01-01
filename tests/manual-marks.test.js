// Importing results again when the student marked courses by hand: UCAM's record counts for what it has, and about the rest they are asked.
import assert from "node:assert/strict";
import test from "node:test";
import { cleanAcademicRecord, openMarks } from "../src/shared/record.js";
import { marksChoice } from "../src/shared/save-review.js";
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
