import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanAliases, codeInText, courseCode, describeChanges, findCode, parseJson, prerequisiteGraph, searchCatalog
} from "../src/shared/catalog.js";
import { formatSlotRange, isValidSlotRange, normalizeSlotTimes, slotRangesOverlap } from "../src/shared/exam-slots.js";
import { creditSummary, examClashes, homeExamSummary, sameDayExams } from "../src/shared/plan.js";
import { isHostEnabled, normalizeSiteInput, originPattern, sitePatterns } from "../src/shared/sites.js";
import { buildCourseReport } from "../src/shared/report.js";

test("describes changed fields with explicit labels for cleared values", () => {
  assert.deepEqual(describeChanges(
    { name: "Programming Lab", credits: 1, examDay: "D4", examSlot: "t2", prerequisites: ["CSE 1111"] },
    { name: "Programming Lab", examDay: "In-Class", prerequisites: ["None"] }
  ), [
    { field: "Credits", oldVal: "1", newVal: "Not listed" },
    { field: "Exam routine", oldVal: "Day 4 · T2", newVal: "In-class / lab viva" },
    { field: "Prerequisites", oldVal: "CSE 1111", newVal: "No prerequisites" }
  ]);
});

test("reports a curriculum-only change and retains both source values", () => {
  const first = { prerequisites: ["CSE 1111"], source: "https://example.test/original" };
  const second = { prerequisites: ["CSE 1111"], source: "https://example.test/revised" };
  const record = variant => ({ name: "Data Structures", prerequisiteVariants: { "BSDS-233": variant } });
  assert.deepEqual(describeChanges(record(first), record(second)), [{
    field: "Prerequisites · BSDS-233",
    oldVal: "CSE 1111\nSource: https://example.test/original",
    newVal: "CSE 1111\nSource: https://example.test/revised"
  }]);
  assert.deepEqual(describeChanges(record(first), record(first)), []);
  assert.equal(describeChanges(record(first), "Data Structures")[0].newVal, "No separate rule");
});

test("uses the default exam ranges when settings are missing or invalid", () => {
  const times = normalizeSlotTimes({ T1: { start: "08:30", end: "10:30" }, T2: { start: "13:30", end: "11:30" }, T4: { start: "17:00", end: "18:00" } });
  assert.deepEqual(times, { T1: { start: "08:30", end: "10:30" }, T2: { start: "11:30", end: "13:30" }, T3: { start: "14:00", end: "16:00" } });
  assert.equal(formatSlotRange(times.T3), "02:00 PM – 04:00 PM");
  assert.equal(formatSlotRange(times.T2), "11:30 AM – 01:30 PM");
});

test("requires valid, forward ranges and distinguishes overlap from adjacent slots", () => {
  const first = { start: "09:00", end: "11:00" };
  assert.equal(isValidSlotRange(first), true);
  assert.equal(isValidSlotRange({ start: "24:01", end: "23:50" }), false);
  assert.equal(isValidSlotRange({ start: "09:00", end: "09:00" }), false);
  assert.equal(isValidSlotRange({ start: "09:00" }), false);
  assert.equal(slotRangesOverlap(first, { start: "10:45", end: "12:00" }), true);
  assert.equal(slotRangesOverlap(first, { start: "11:00", end: "13:00" }), false);
  assert.equal(slotRangesOverlap(first, undefined), false);
});

test("normalizes course codes", () => {
  assert.equal(courseCode(" cse1111 "), "CSE 1111");
  assert.equal(courseCode("eee 2105a"), "EEE 2105A");
});

test("uses a program's prerequisites and orders roadmap stages", () => {
  const catalog = {
    "CSE 1110": { name: "A" },
    "CSE 1111": { name: "B", prerequisites: ["CSE 1110"] },
    "CSE 2215": { name: "C", prerequisites: ["CSE 1111", "CSE 1110"],
      prerequisiteVariants: { "BSDS-233": { prerequisites: ["CSE 1110"], source: "x" } } }
  };
  assert.deepEqual(prerequisiteGraph(catalog).stages("CSE 2215").map(s => s.codes), [["CSE 1110"], ["CSE 1111"]]);
  assert.deepEqual(prerequisiteGraph(catalog, "BSDS-233").chain("CSE 2215").directCodes, ["CSE 1110"]);
  assert.equal(prerequisiteGraph(catalog).curriculum, "BSCSE-current");
  assert.deepEqual(prerequisiteGraph(catalog).unlocks("CSE 1110"), ["CSE 1111", "CSE 2215"]);
});

test("ranks search results by code before name", () => {
  const catalog = { "CSE 1111": { name: "Data" }, "DS 1101": { name: "Intro" }, "CSE 2216": { name: "Lab cse1" } };
  assert.deepEqual(searchCatalog(catalog, "cse1").map(([code]) => code), ["CSE 1111", "CSE 2216"]);
  assert.deepEqual(searchCatalog(catalog, "data", ["CSE 1111"]), []);
});

test("rejects duplicate JSON keys", () => {
  assert.throws(() => parseJson('{"A 1": "x", "A 1": "y"}'), /Duplicate JSON key/);
  assert.deepEqual(parseJson('{"a": {"b": 1}, "b": 2}'), { a: { b: 1 }, b: 2 });
});

test("finds same-day exams, clashes and credits", () => {
  const times = normalizeSlotTimes();
  const catalog = {
    "A 1": { name: "One", examDay: "Day 1", examSlot: "T1", credits: 3 },
    "A 2": { name: "Two", examDay: "Day 1", examSlot: "T1" },
    "A 3": { name: "Three", examDay: "Day 1", examSlot: "T2", credits: 1.5 }
  };
  const plan = ["A 1", "A 2", "A 3"];
  assert.deepEqual(sameDayExams(plan, catalog)[0].count, 3);
  assert.deepEqual(examClashes(plan, catalog, times), [{ day: "Day 1", slots: ["T1"], courses: ["A 1", "A 2"] }]);
  assert.equal(creditSummary(plan, catalog).label, "4.5 known credits · 1 missing");
  assert.equal(homeExamSummary(examClashes(plan, catalog, times), sameDayExams(plan, catalog)).conflicts.label, "Time conflict: Day 1 (T1)");
});

test("matches enabled websites and their permission patterns", () => {
  assert.equal(isHostEnabled("cse.uiu.ac.bd", ["uiu.ac.bd"]), true);
  assert.equal(isHostEnabled("uiu.ac.bd", ["*.uiu.ac.bd"]), true);
  assert.equal(isHostEnabled("evil-uiu.ac.bd", ["uiu.ac.bd"]), false);
  assert.equal(isHostEnabled("a.example.com", ["*example.com"]), true);
  assert.equal(originPattern("*.uiu.ac.bd"), "*://*.uiu.ac.bd/*");
  assert.deepEqual(sitePatterns("ucam.uiu.ac.bd"), ["*://ucam.uiu.ac.bd/*", "*://*.ucam.uiu.ac.bd/*"]);
  assert.equal(normalizeSiteInput("https://UCAM.uiu.ac.bd/Student/"), "ucam.uiu.ac.bd");
  assert.equal(normalizeSiteInput("localhost"), "");
});

test("keeps report text on one Markdown line", () => {
  const report = buildCourseReport("correction", "CSE 1111", { name: "A\n## B|C", prerequisites: ["CSE 1110"] });
  assert.equal(report.title, "[Course correction] CSE 1111 — A ## B|C");
  assert.match(report.body, /- \*\*Course name:\*\* A ## B\\\|C/);
  assert.equal(report.labels, "data-correction");
});

test("old three-digit codes lead to the course under its current code", () => {
  const catalog = { "CSE 3715": { name: "Data Communication" }, "CSE 2215": { name: "Data Structure" }, "CSE 489": { name: "Own course" } };
  const aliases = cleanAliases({ codes: { "CSE 315": "CSE 3715", "CSE 489": "CSE 3715", "CSI 217": "CSE 2215", "CSE 999": "CSE 9999", bad: "x" } });
  assert.deepEqual(Object.keys(aliases), ["CSE 315", "CSE 489", "CSI 217", "CSE 999"]);
  assert.equal(findCode("cse315", catalog, aliases), "CSE 3715");
  assert.equal(findCode("CSE 489", catalog, aliases), "CSE 489", "a code in the catalog comes first");
  assert.equal(findCode("CSE 999", catalog, aliases), "");
  assert.equal(codeInText("Fall 2026: csi-217, CSI 217 (A)", catalog, aliases), "CSE 2215");
  assert.equal(codeInText("nothing here", catalog, aliases), "");
  const found = query => searchCatalog(catalog, query, [], aliases).map(([code]) => code);
  assert.deepEqual(found("CSE 315"), ["CSE 3715"]);
  assert.deepEqual(found("csi2"), ["CSE 2215"]);
  assert.deepEqual(found("CSE 489"), ["CSE 489"]);
  assert.deepEqual(found("csi"), []);
});
