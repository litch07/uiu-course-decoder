import assert from "node:assert/strict";
import test from "node:test";
import { cleanAcademicRecord, cleanResults, courseStates, readSummary } from "../src/shared/record.js";
import { testService } from "./helpers.js";
import { resultsCsv, resultsMarkdown, resultsReport } from "../src/shared/results-export.js";

const catalog = {
  "CSE 1111": { name: "Structured Programming", credits: 3 },
  "CSE 1112": { name: "Programming Laboratory", credits: 1 },
  "CSE 3421": { name: "Software Engineering", credits: 3 },
  "CSE 4891": { name: "Data Mining", credits: 3 }
};
const attempts = [
  { term: "233", code: "CSI 121", title: "Structured Programming (old code)", credits: 3, grade: "B", point: 3 },
  { term: "262", code: "CSE 3421", credits: 3, grade: "F", point: 0 },
  { term: "273", code: "CSE 1111", credits: 3, status: "running" },
  { term: "273", code: "CSE 3421", credits: 3, grade: "A", point: 4 }
];
const record = cleanAcademicRecord({ source: "ucam", batch: "233", degreeCredits: 138, cgpa: 3.4, attempts, marked: ["CSE 1112"] });
const aliases = { "CSI 121": "CSE 1111" };
const report = resultsReport({ record, states: courseStates(record, catalog, aliases), catalog, program: { credits: 141 },
  programName: "B.Sc. in CSE", major: "AI and Data Science", planned: ["CSE 4891", "CSE 3421"], planTerm: "281", date: "2027-12-01" });

test("CSV quotes commas, quotes and line breaks, preserves zero, and neutralizes spreadsheet formulas", () => {
  const data = { groups: [{ term: "263", rows: [
    { code: "CSE 1000", name: 'Theory, "Methods"\nLab', credits: 3, grade: "F", point: 0, status: "Failed" },
    { code: "CSE 1001", name: ' =HYPERLINK("example")', grade: "+unsafe", status: "Planned" }
  ] }] };
  assert.equal(resultsCsv(data), [
    "Trimester,Course Code,Course Name,Credits,Grade,Point,Status",
    '263,CSE 1000,"Theory, ""Methods""\nLab",3,F,0,Failed',
    `263,CSE 1001,"' =HYPERLINK(""example"")",,'+unsafe,,Planned`,
    ""
  ].join("\r\n"));
});

test("Markdown includes the summary, aligned columns and escaped literal course names", () => {
  const markdown = resultsMarkdown(report);
  assert.match(markdown, /^# Academic Results Summary\n\nB\.Sc\. in CSE · Batch 233 · Major: AI and Data Science · Generated 2027-12-01/);
  assert.match(markdown, /\*\*Completed credits:\*\* 7 \/ 138/);
  assert.match(markdown, /\*\*CGPA:\*\* 3\.40/);
  assert.match(markdown, /\| Course ID \| Course Name \| Credit \| Grade \| Grade Point \| Status \|\n\| --- \| --- \| ---: \| --- \| ---: \| --- \|/);
  const group = { term: "273", label: "Trimester 13", rows: [{ code: "A 123", name: "Data | Logic\n<script>", status: "Planned" }] };
  assert.ok(resultsMarkdown({ ...report, groups: [group] }).includes("| A 123 | Data \\| Logic &lt;script&gt; |  |  |  | Planned |"));
});

test("exports preserve attempts and show trimester 13 and later plans with distinct retake statuses", () => {
  const [first, ninth, thirteenth, fourteenth, marked] = report.groups;
  assert.equal(report.name, "uiu-results-batch-233");
  assert.equal(first.rows[0].code, "CSI 121");
  assert.equal(ninth.rows[0].point, 0);
  assert.equal(thirteenth.label, "Trimester 13 · Fall 2027 (273)");
  assert.deepEqual(thirteenth.rows.map(({ status }) => status), ["Running (retake)", "Completed (retake)"]);
  assert.match(fourteenth.label, /^Trimester 14/);
  assert.deepEqual(fourteenth.rows.map(({ status }) => status), ["Planned", "Planned (retake)"]);
  assert.equal(marked.rows[0].status, "Marked completed");
  assert.deepEqual(report.figures.slice(0, 3), [["Completed credits", "7 / 138"], ["Running credits, including retakes", "3"], ["Planned credits, including retakes", "6"]]);
  assert.match(resultsCsv(report), /281,CSE 4891,Data Mining,3,,,Planned/);
});

test("credits say when they include retakes, because Results leaves those out", () => {
  const own = cleanAcademicRecord({ source: "ucam", batch: "233", attempts: [{ term: "273", code: "CSE 1111", credits: 3, status: "running" }] });
  const { figures } = resultsReport({ record: own, states: courseStates(own, catalog, {}), catalog, planned: ["CSE 4891"], planTerm: "281", date: "2027-12-01" });
  assert.deepEqual(figures, [["Running credits", "3"], ["Planned credits", "3"]], "a count of zero is left out");
});

test("attempted credits are UCAM's: passed and failed, with the marked courses like the completed credits", () => {
  const figures = (marked, grade) => {
    const own = cleanAcademicRecord({ source: "ucam", completedCredits: 3, attemptedCredits: 6, marked, attempts: [
      { term: "233", code: "CSE 1111", credits: 3, grade: "A", point: 4 }, { term: "233", code: "CSE 3421", credits: 3, grade, point: 0 }] });
    return resultsReport({ record: own, states: courseStates(own, catalog, {}), catalog, date: "2027-12-01" }).figures.filter(([label]) => /^(?:Completed|Attempted)/.test(label));
  };
  assert.deepEqual(figures([], "F"), [["Completed credits", "3"], ["Attempted credits, including failed", "6"]]);
  assert.deepEqual(figures(["CSE 1112"], "F"), [["Completed credits", "4"], ["Attempted credits, including failed", "7"]]);
  assert.equal(figures([], "B")[1][0], "Attempted credits");
});

test("only a reported CGPA is exported and a CGPA-only change is stored", async () => {
  const rows = [["Trimester", "GPA", "CGPA"], ["273", "", ""], ["272", "4", "3.66"], ["271", "4", "3.4"]];
  assert.equal(readSummary(rows).cgpa, 3.66);
  assert.equal(readSummary([rows[0], ["271", "0", "0.00"]]).cgpa, 0);
  assert.equal(readSummary([rows[0], ["271", "4", "—"]]).cgpa, undefined);
  assert.equal(cleanResults({ attempts, cgpa: 4.1 }).cgpa, undefined);
  const { send, state } = testService({ academicRecord: record });
  await send({ type: "SAVE_RESULTS", source: "ucam", results: { ...record, cgpa: 3.66 } });
  assert.equal(state.academicRecord.cgpa, 3.66);
});
