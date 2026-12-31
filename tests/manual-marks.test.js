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
const say = strip => [strip.title, strip.text].filter(Boolean).join(" ");

function setup(academicRecord) {
  const service = testService({ courses, studentProfile: profile, academicRecord }, { aliases: { codes: aliases }, now: () => 5 });
  return { ...service,
    press: (attempts, answer) => service.send({ type: "SAVE_PAGE", capture: { kind: "results", program: "BSCSE", batch: "243", attempts }, answer }) };
}
/** What a button of the strip sends. */
const answerOf = (strip, label) => { const { act } = strip.buttons.find(button => button.label === label); return { choice: act.answer, asks: act.asks }; };

test("only marks that UCAM does not have are open, also under an old code", () => {
  const record = cleanAcademicRecord({ marked: ["CSE 1111", "CSE 2233"] });
  assert.deepEqual(openMarks(record, [passed("CSI 121")], courses, aliases), ["CSE 2233"]);
  assert.deepEqual(openMarks(cleanAcademicRecord(), [passed("CSI 121")], courses, aliases), []);
});

test("without marks, or when UCAM has them all, an import saves at once", async () => {
  const none = setup(saved([]));
  assert.equal(say((await none.press([passed("CSE 1112"), passed("PHY 2105")])).strip), "Results updated. 1 course new or changed.");
  const all = setup(saved(["CSE 1111"], { markedGrades: { "CSE 1111": "A" } }));
  const { strip } = await all.press([passed("CSE 1112"), passed("CSI 121", "C")]);
  assert.equal(say(strip), "Results updated. 1 course you marked now uses UCAM’s record. 1 course new or changed.");
  assert.deepEqual([all.state.academicRecord.marked, all.state.academicRecord.markedGrades], [[], undefined], "the mark and its grade are over");
});

test("marks that UCAM does not have ask first, and Keep is the main button", async () => {
  const { press, state, send } = setup(saved(["CSE 1111", "CSE 2233"], { markedGrades: { "CSE 2233": "B+" } }));
  const found = [passed("CSE 1112"), passed("CSI 121", "C")];
  const { strip, saved: isSaved } = await press(found);
  assert.equal(say(strip), "Not saved yet. You marked CSE 2233 as completed, but UCAM does not have it yet.");
  assert.doesNotMatch(say(strip), /B\+/, "no grade on UCAM's page");
  assert.deepEqual(strip.buttons.map(({ label, main }) => [label, main]), [["Replace with UCAM only", false], ["Keep my manual marks", true]]);
  assert.deepEqual([isSaved, state.academicRecord.attempts.length], [undefined, 1], "nothing is saved before the answer");

  const kept = await press(found, answerOf(strip, "Keep my manual marks"));
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades, state.academicRecord.attempts.length], [["CSE 2233"], { "CSE 2233": "B+" }, 2]);
  await send({ type: "UNDO_SAVE", id: kept.undo });
  assert.deepEqual(state.academicRecord.marked, ["CSE 1111", "CSE 2233"]);

  const replaced = await press(found, answerOf(strip, "Replace with UCAM only"));
  assert.match(say(replaced.strip), /1 manual mark removed\./);
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades], [[], undefined]);
});

test("the choice also works when UCAM has nothing new", async () => {
  const { press, state } = setup(saved(["CSE 2233"]));
  const { strip } = await press([passed("CSE 1112")]);
  assert.match((await press([passed("CSE 1112")], answerOf(strip, "Keep my manual marks"))).strip.text, /^Nothing changed/);
  await press([passed("CSE 1112")], answerOf(strip, "Replace with UCAM only"));
  assert.deepEqual(state.academicRecord.marked, []);
});

test("a course that would be lost and open marks are one question, and an old answer does not count", async () => {
  const { press, state, send } = setup(saved(["CSE 2233"]));
  const { strip } = await press([passed("PHY 2105")]);
  assert.equal(strip.text, "CSE 1112 is not in these results. Saving removes it from your results. You marked CSE 2233 as completed, but UCAM does not have it yet.");
  assert.deepEqual(strip.buttons.map(({ label }) => label), ["Not now", "Replace with UCAM only", "Keep my manual marks"]);
  const answer = answerOf(strip, "Replace with UCAM only");
  await send({ type: "MARK_DONE", code: "ENG 1013", done: true });
  assert.match((await press([passed("PHY 2105")], answer)).strip.text, /CSE 2233 and ENG 1013 as completed, but UCAM does not have them yet/, "another mark came in between");
  assert.equal(state.academicRecord.marked.length, 2);
});

test("the review in the extension keeps the marks unless the student drops them", async () => {
  const { send, state } = setup(saved(["CSE 1111", "CSE 2233"], { markedGrades: { "CSE 2233": "B+" } }));
  const save = own => send({ type: "SAVE_RESULTS", source: "ucam", results: { attempts: [passed("CSI 121")] }, ...own });
  await save();
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades], [["CSE 2233"], { "CSE 2233": "B+" }]);
  await save({ dropMarks: true });
  assert.deepEqual([state.academicRecord.marked, "markedGrades" in state.academicRecord], [[], false]);
  assert.equal(marksChoice(["CSE 2233", "ENG 1013"], { "CSE 2233": "B+" }).text, "You marked CSE 2233 (B+) and ENG 1013 as completed, but UCAM does not have them yet.");
  assert.equal(marksChoice([]), null);
});
