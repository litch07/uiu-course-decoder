// UCAM's own figures, the courses and grades a student adds to them, and what the exports call each number.
import assert from "node:assert/strict";
import test from "node:test";
import { cgpaLabel, gradeAverages, PASSING_GRADES, termGpaLabel } from "../src/shared/grading.js";
import { creditCard } from "../src/shared/progress-page.js";
import { cleanAcademicRecord, cleanStudent, completedCredits, courseStates, isPass, readSummary } from "../src/shared/record.js";
import { resultsCsv, resultsMarkdown, resultsReport, sourceLine } from "../src/shared/results-export.js";
import { cleanCapture, readResults } from "../src/shared/ucam-page.js";
import { fakePage, fixture, testService } from "./helpers.js";

const html = fixture("ucam-history.html");
const LABEL = (id, value = ".*?") => new RegExp(`(<span id="ctl00_MainContainer_${id}"[^>]*>)${value}(</span>)`);
const withLabel = (page, id, value) => page.replace(LABEL(id), `$1${value}$2`);
const read = page => readResults(fakePage(page).doc);
const catalog = { "CSE 1111": { credits: 3 }, "CSE 2233": { name: "Theory of Computation", credits: 3 }, "ENG 1013": { credits: 3 } };
const aliases = { "CSI 121": "CSE 1111" };
const record = (found, own = {}) => cleanAcademicRecord({ ...found, source: "ucam", loadedAt: 1, ...own });
const statesOf = item => courseStates(item, catalog, aliases);
const reportOf = (item, own = {}) => resultsReport({ record: item, states: statesOf(item), catalog, date: "2026-12-31", ...own });

test("UCAM's page gives its CGPA, credits and the transcript figures of each trimester", () => {
  const { cgpa, completedCredits: completed, attemptedCredits, waivedCredits, degreeCredits, terms } = read(html);
  assert.deepEqual([cgpa, completed, attemptedCredits, waivedCredits, degreeCredits], [1.44, 10, 20, 0, 138]);
  assert.deepEqual(terms, { "243": { credits: 10, gpa: 1.1 }, "251": { credits: 9, gpa: 1.33 } });
});

test("the made-up page adds up: what we work out is what it says", () => {
  const { attempts } = read(html);
  const own = record({ attempts });
  const { cgpa, terms, estimated } = gradeAverages(statesOf(own), own);
  assert.deepEqual([cgpa.toFixed(2), terms.get("243").gpa.toFixed(2), terms.get("251").gpa.toFixed(2), estimated], ["1.44", "1.10", "1.33", true]);
  assert.equal(completedCredits(statesOf(own)), 10);
});

test("the figures for probation are never taken for those of the transcript", () => {
  assert.equal(read(withLabel(html, "lblCGPA", "")).cgpa, 1.44, "without the label the newest trimester counts, 1.21 is for probation");
  const probation = [["Trimester", "Credit(Probation)", "Term GPA(Probation)", "CGPA(Probation)"], ["243", "10.0", "1.10", "1.10"]];
  assert.deepEqual(readSummary(probation), { cgpa: undefined, terms: null });
});

test("each missing figure falls back on its own", () => {
  const noSummary = html.replace(/<table[^>]*gvResult"[\s\S]*?<\/table>/, "");
  const first = record(read(noSummary));
  const averages = gradeAverages(statesOf(first), first);
  assert.deepEqual([cgpaLabel(averages), termGpaLabel(averages.terms.get("243"))], ["CGPA", "Estimated trimester GPA"]);
  const second = record(read(withLabel(withLabel(noSummary, "lblCGPA", "--"), "lblCompletedCr", "")));
  assert.deepEqual([second.cgpa, second.completedCredits, "terms" in second], [undefined, undefined, false]);
  assert.equal(cgpaLabel(gradeAverages(statesOf(second), second)), "Estimated CGPA");
  assert.equal(completedCredits(statesOf(second), second), 10, "added up from the courses");
});

test("UCAM's figures win over our own, and 0.00 before the first grade says nothing", () => {
  const own = record(read(withLabel(withLabel(html, "lblCGPA", "1.50"), "lblCompletedCr", "13.00")));
  assert.deepEqual([gradeAverages(statesOf(own), own).cgpa, completedCredits(statesOf(own), own)], [1.5, 13]);
  const fresh = record({ cgpa: 0, attempts: [{ term: "263", code: "CSE 1111", status: "running", credits: 3 }] });
  assert.equal(gradeAverages(statesOf(fresh), fresh).cgpa, null);
});

test("broken or old records keep working without the new figures", () => {
  const attempts = [{ term: "243", code: "CSE 1111", grade: "A", credits: 3 }];
  const old = cleanAcademicRecord({ source: "ucam", loadedAt: 1, attempts, marked: ["ENG 1013"] });
  assert.deepEqual(Object.keys(old), ["loadedAt", "source", "program", "batch", "degreeCredits", "attempts", "marked"]);
  const broken = cleanAcademicRecord({ attempts, cgpa: "3.9", completedCredits: -1, attemptedCredits: NaN, terms: { x: { credits: 3, gpa: 4 }, "243": { credits: 3, gpa: 9 } },
    marked: ["ENG 1013"], markedGrades: { "ENG 1013": "F", "CSE 9999": "A" } });
  assert.deepEqual(broken, { ...old, source: "", loadedAt: 0 });
});

test("a marked course adds its credits and leaves UCAM's CGPA alone until it has a grade", () => {
  const found = read(html);
  const plain = record(found, { marked: ["CSE 2233"] });
  assert.deepEqual([completedCredits(statesOf(plain), plain), gradeAverages(statesOf(plain), plain).cgpa, gradeAverages(statesOf(plain), plain).estimated], [13, 1.44, false]);
  const card = item => creditCard({ record: item, states: statesOf(item), completed: completedCredits(statesOf(item), item) });
  assert.deepEqual([card(plain).title, card(plain).text], ["13 of 138 credits completed", "Includes 3 credits you marked."]);

  const graded = record(found, { marked: ["CSE 2233"], markedGrades: { "CSE 2233": "A" } });
  const averages = gradeAverages(statesOf(graded), graded);
  assert.deepEqual([averages.cgpa.toFixed(2), cgpaLabel(averages)], [((22.99 + 12) / 19).toFixed(2), "Estimated CGPA"]);
  assert.equal(averages.terms.get("243").estimated, false, "the trimesters stay UCAM's");
  assert.equal(card(graded).text, "Includes 3 credits you marked and 1 grade you added.");
});

test("a mark for a course that UCAM has by now counts for nothing, nor does its grade", () => {
  const own = record(read(html), { marked: ["CSE 1111"], markedGrades: { "CSE 1111": "A" } });
  assert.deepEqual([completedCredits(statesOf(own), own), gradeAverages(statesOf(own), own).cgpa, sourceLine(own, statesOf(own))], [10, 1.44, "Source: UCAM Course History"]);
});

test("every grade to choose from passes a course", () => {
  assert.equal(PASSING_GRADES.length, 10);
  assert.ok(PASSING_GRADES.every(isPass) && !isPass("F") && !isPass(undefined));
});

test("exports name their source and say Estimated only for what is worked out", () => {
  const found = read(html);
  const source = item => sourceLine(item, statesOf(item));
  const grades = { marked: ["CSE 2233"], markedGrades: { "CSE 2233": "B+" } };
  assert.equal(source(record(found)), "Source: UCAM Course History");
  assert.equal(source(record(found, { marked: ["CSE 2233"] })), "Source: UCAM Course History + 3 credits marked manually");
  assert.equal(source(record(found, grades)), "Source: UCAM Course History + 3 credits marked manually, 1 grade added manually");
  assert.equal(source(cleanAcademicRecord({ marked: ["CSE 2233", "ENG 1013"] })), "Source: 6 credits marked manually");
  assert.equal(source(cleanAcademicRecord({ marked: ["XYZ 1000"] })), "Source: 1 course marked manually", "credits that are not known");
  assert.equal(source(record(found, { source: "paste" })), "Source: Pasted Course History");
  assert.equal(source(cleanAcademicRecord()), "Source: My plan");

  const official = resultsMarkdown(reportOf(record(found)));
  assert.match(official, /\nUnofficial summary\.\n\nSource: UCAM Course History\n\n/);
  assert.match(official, /\*\*CGPA:\*\* 1\.44/);
  assert.match(official, /\*\*Completed credits:\*\* 10 \/ 138/);
  assert.match(official, /\nTrimester GPA: 1\.10\n/);
  assert.doesNotMatch(official, /Estimated/);
  const mixed = reportOf(record(found, grades));
  assert.match(resultsMarkdown(mixed), /\*\*Estimated CGPA:\*\* 1\.74/);
  assert.match(resultsCsv(mixed), /,CSE 2233,Theory of Computation,3,B\+,3\.33,Marked completed/);
});

test("the name and ID are only in an export when they were chosen, and never in the CSV", () => {
  const own = record(read(html));
  assert.doesNotMatch(resultsMarkdown(reportOf(own)), /Test Student|0000000000/);
  const chosen = reportOf(own, { details: [["Student name", "Test *Student*"], ["Student ID", "0000000000"]] });
  assert.match(resultsMarkdown(chosen), /\nStudent name: Test \\\*Student\\\*\n\nStudent ID: 0000000000\n/);
  assert.doesNotMatch(resultsCsv(chosen), /Student|0000000000/);
});

test("the name and ID are saved apart from the results, and a pasted table never changes them", async () => {
  const { send, state } = testService({ courses: catalog }, { now: () => 5 });
  const { status, ...capture } = read(html);
  assert.deepEqual(cleanCapture(capture), capture);
  const { student, kind, ...results } = capture;
  assert.equal((await send({ type: "SAVE_RESULTS", results, source: "ucam", student })).ok, true);
  assert.deepEqual(state.studentDetails, { name: "Test Student", id: "0000000000" });
  assert.doesNotMatch(JSON.stringify(state.academicRecord), /Test Student|0000000000/);
  await send({ type: "SAVE_RESULTS", results, source: "paste", student: { name: "Other", id: "1111111111" } });
  assert.equal(state.studentDetails.name, "Test Student");
  assert.equal(cleanStudent({ name: " ", id: "12 34" }), null);
});

test("an update on UCAM's page saves new figures once, then nothing changed, and Undo takes all of it back", async () => {
  const { send, state } = testService({ courses: catalog, studentProfile: { program: "BSCSE-current", batch: "243", major: "" } }, { now: () => 5 });
  const { status, ...capture } = read(html);
  const { completedCredits: total, terms, student, ...older } = capture;
  const press = item => send({ type: "SAVE_PAGE", capture: item });
  await press(older);
  assert.equal(state.studentDetails, undefined);
  const { strip, undo } = await press(capture);
  assert.equal(strip.title, "Results updated.");
  assert.deepEqual([state.academicRecord.completedCredits, state.studentDetails], [total, student]);
  assert.match((await press(capture)).strip.text, /^Nothing changed/);
  await send({ type: "UNDO_SAVE", id: undo });
  assert.deepEqual([state.academicRecord.completedCredits, state.studentDetails], [undefined, undefined]);
});

test("marking stays one press, a grade can follow, and both stay after an update from UCAM", async () => {
  const { send, state } = testService({}, { now: () => 5 });
  const mark = own => send({ type: "MARK_DONE", code: "CSE 2233", done: true, ...own });
  await mark();
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades], [["CSE 2233"], undefined]);
  await send({ type: "MARK_DONE", code: "ENG 1013", done: true });
  await mark({ grade: "B+" });
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades], [["CSE 2233", "ENG 1013"], { "CSE 2233": "B+" }]);
  const { attempts } = read(html);
  await send({ type: "SAVE_RESULTS", results: { attempts }, source: "ucam" });
  assert.deepEqual(state.academicRecord.markedGrades, { "CSE 2233": "B+" });
  await mark({ grade: "F" });
  assert.equal(state.academicRecord.markedGrades, undefined, "a grade that does not pass is not kept");
  await mark({ grade: "A" });
  await send({ type: "MARK_DONE", code: "CSE 2233", done: false });
  assert.deepEqual([state.academicRecord.marked, state.academicRecord.markedGrades], [["ENG 1013"], undefined]);
});

test("waived credits without a readable course are said, waived courses are not", () => {
  const card = page => { const own = record(read(page)); return creditCard({ record: own, states: statesOf(own), completed: 10 }).note; };
  const waived = withLabel(html, "lblWaivedTransferCr", "6.00");
  assert.equal(card(html), "");
  assert.equal(card(waived), "UCAM lists 6 waived or transferred credits, but their courses could not be read.");
  const row = '<tr><th>Trimester</th><th>Course ID</th><th>Course Name</th><th>Credit</th></tr><tr><td></td><td>ENG 1011</td><td>English I</td><td>3.00</td></tr>';
  assert.equal(card(waived.replace(/<tr><td colspan="4">.*?<\/tr>/, row)), "");
});
