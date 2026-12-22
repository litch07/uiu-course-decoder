import assert from "node:assert/strict";
import test from "node:test";
import { PROGRAM_LABELS, programUnit } from "../src/shared/programs.js";
import { guessTerm, shiftTerm, parseTerm, termName } from "../src/shared/term.js";
import { formatTime, parseTime, parseTimeRange, parseWeekday } from "../src/shared/time.js";

test("reads the time formats UIU uses", () => {
  for (const [text, minutes] of [["08:30:AM", 510], ["01:51 PM", 831], ["1:51pm", 831], ["12:00 AM", 0], ["12:30 PM", 750],
    ["13:00 PM", null], ["0:10 AM", null], ["10:75 AM", null], ["", null], [undefined, null]]) {
    assert.equal(parseTime(text), minutes, String(text));
  }
  assert.equal(formatTime(831), "1:51 PM");
  assert.equal(formatTime(0), "12:00 AM");
  assert.deepEqual(parseTimeRange("01:51 PM-03:10 PM"), { start: 831, end: 910 });
  assert.deepEqual(parseTimeRange("02:30 PM - 04:30 PM"), { start: 870, end: 990 });
  assert.equal(parseTimeRange("03:10 PM-01:51 PM"), null);
  assert.equal(parseTimeRange("01:51 PM"), null);
});

test("reads full and short day names", () => {
  assert.deepEqual(["Saturday", "SUN", "Tues", "Thurs.", "friday"].map(parseWeekday), ["Sat", "Sun", "Tue", "Thu", "Fri"]);
  assert.deepEqual(["S", "Su", "Satday", "", null].map(parseWeekday), ["", "", "", "", ""]);
});

test("converts term names and codes both ways", () => {
  for (const text of ["263", "Fall 2026", "fall, 2026", "263 - Fall 2026 (Trimester)", "for the Fall 2026"]) {
    assert.equal(parseTerm(text), "263", text);
  }
  assert.equal(termName("271"), "Spring 2027");
  assert.equal(termName("274"), "");
  assert.equal(parseTerm("Autumn 2026"), "");
});

test("knows the school of every program", () => {
  for (const program of Object.keys(PROGRAM_LABELS)) assert.match(programUnit(program).school, /^School of /, program);
  assert.equal(programUnit("BSDS-233").department, "Computer Science and Engineering");
  assert.equal(programUnit("GONE-1"), null);
});

test("a date suggests a term, and terms can be stepped", () => {
  assert.equal(guessTerm(new Date(2026, 11, 22)), "263");
  assert.equal(guessTerm(new Date(2027, 0, 20)), "263");
  assert.equal(guessTerm(new Date(2027, 1, 9)), "271");
  assert.equal(guessTerm(new Date(2027, 6, 1)), "272");
  assert.equal(shiftTerm("263", 1), "271");
  assert.equal(shiftTerm("271", -1), "263");
});
