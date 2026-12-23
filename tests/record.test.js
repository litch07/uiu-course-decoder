import assert from "node:assert/strict";
import test from "node:test";
import { creditMinimum, courseMark, eligibility, missingCourses, reachedTrimesters, suggestedCourses } from "../src/shared/eligibility.js";
import { programFromUcam } from "../src/shared/programs.js";
import {
  attemptText, changedStates, cleanAcademicRecord, cleanResults, completedCredits, courseStates, hasRecord, parseResults,
  readAttempts, resultColumns, runningElsewhere, stateLabel
} from "../src/shared/record.js";
import { cleanCapture, isCourseHistory } from "../src/shared/ucam-page.js";
import { fixture, testService } from "./helpers.js";

const catalog = Object.fromEntries([["CSE 1111", 3], ["CSE 1115", 3], ["MATH 1151", 3]].map(([code, credits]) => [code, { name: code, credits }]));
const aliases = { "CSI 121": "CSE 1111" };

/** The cells of the results table in the synthetic page, as the browser would give them. */
const pageRows = () => fixture("ucam-history.html").split('id="ctl00_MainContainer_gvRegisteredCourse">')[1].split("</table>")[0]
  .match(/<tr>.*<\/tr>/g).map(row => row.match(/<t[hd]>.*?<\/t[hd]>/g).map(cell => cell.replace(/<[^>]*>/g, "")));
const states = () => courseStates(cleanAcademicRecord({ attempts: readAttempts(pageRows()) }), catalog, aliases);

test("results: every kind of row gets its state, old codes under the current one", () => {
  const all = states();
  assert.deepEqual(Object.fromEntries(Object.entries(all).map(([code, item]) => [code, stateLabel(item)])), {
    "CSE 1110": "Done", "CSE 1111": "Done", "MATH 1151": "Running", "ENG 1011": "Dropped", "CSE 1115": "Done, retaking",
    "PHY 2105": "Failed", "BDS 1201": "Other", "CSE 2215": "Running"
  });
  assert.equal(completedCredits(all), 7, "failed, dropped, running and unknown grades do not count, a retaken course counts once");
  assert.deepEqual(all["MATH 1151"].attempts.map(attemptText), ["Fall 2024: F", "Fall 2026: running"]);
  assert.equal(attemptText(all["BDS 1201"].attempts[0]), "Spring 2025: I");
});

test("results: a withdrawn course is told apart and does not count as done", () => {
  const cells = ["243", "PHY 2106", "Physics Laboratory", "1.00", "W", "0", "Withdraw"];
  for (const attempts of [readAttempts([cells]), parseResults(cells.join("\t")).attempts, parseResults(cells.join(" ")).attempts]) {
    assert.deepEqual(attempts, [{ term: "243", code: "PHY 2106", title: "Physics Laboratory", credits: 1, grade: "W", status: "withdrawn" }]);
    const [item] = Object.values(courseStates(cleanAcademicRecord({ attempts })));
    assert.deepEqual([stateLabel(item), attemptText(item.attempts[0])], ["Withdrawn", "Fall 2024: withdrawn"]);
    assert.equal(completedCredits({ item }), 0);
  }
  const state = (...rows) => Object.values(courseStates(cleanAcademicRecord({ attempts: rows.map(([term, grade, status = ""]) => ({ term, code: "PHY 2106", grade, status })) })))[0].state;
  assert.equal(state(["243", "W"]), "withdrawn", "records saved before had only the grade");
  assert.equal(state(["243", "W"], ["251", "B"]), "done");
  assert.equal(state(["243", "W"], ["251", "", "dropped"]), "dropped", "the later one");
});

test("results: columns are found by their names, and a renamed or missing one does no harm", () => {
  const moved = [["Course Status", "Grade", "Course ID", "Trimester", "Credit", "Course Name"], ["", "B-", "CSE 1110", "243", "1.00", "Intro"], ["Dp", "", "CSE 1112", "243", "1.00", "Lab"]];
  assert.deepEqual(readAttempts(moved).map(({ term, code, credits, grade, status }) => [term, code, credits, grade, status]),
    [["243", "CSE 1110", 1, "B-", ""], ["243", "CSE 1112", 1, "", "dropped"]]);
  assert.equal(resultColumns(["SL", "Code", "Title", "Credits", "Grade"]), null, "Taken Courses is another table");
  assert.deepEqual(readAttempts([["Trimester", "GPA", "CGPA"], ["243", "4.00", "4.00"]]), []);
  assert.deepEqual(readAttempts([["Course ID", "Course Name", "Credit"], ["ENG 1011", "English I", "3.00"]], { waived: true }),
    [{ term: "", code: "ENG 1011", title: "English I", credits: 3, grade: "", status: "waived" }]);
  assert.deepEqual(readAttempts([["No Data Found !"]], { waived: true }), []);
  assert.equal(readAttempts([["243", "CSE 1110", "Intro", "1.00", "", "", "On hold"]])[0].grade, "On hold", "an unknown status is shown as written");
});

test("results: pasted text reads like the page, with or without the header and tabs", () => {
  const rows = pageRows();
  const text = rows.map(cells => cells.join("\t")).join("\n");
  assert.deepEqual(parseResults(text).attempts, readAttempts(rows));
  assert.deepEqual(parseResults("Course History\n" + text.split("\n").slice(1).join("\r\n")).attempts, readAttempts(rows));
  assert.deepEqual(parseResults("243 CSE 1110 Introduction to Computer Systems 1.00 A 4.00\n263 CSE 2215 Data Structure 3.00 Running Course").attempts
    .map(({ code, title, grade, status }) => [code, title, grade, status]),
  [["CSE 1110", "Introduction to Computer Systems", "A", ""], ["CSE 2215", "Data Structure", "", "running"]]);
  assert.equal(parseResults("Saturday\nCSE 1111 (A)\t08:30 AM-09:50 AM"), null);
  assert.equal(parseResults(""), null);
});

test("record: broken data gives an empty record, and marks never win over results", () => {
  assert.equal(hasRecord(cleanAcademicRecord(null)), false);
  assert.deepEqual(cleanAcademicRecord({ attempts: [{ code: "x" }, 5, null], marked: "CSE", batch: "2024", degreeCredits: -1 }),
    { loadedAt: 0, source: "", program: "", batch: "", degreeCredits: null, attempts: [], marked: [] });
  assert.equal(cleanResults({ attempts: [] }), null);
  const record = cleanAcademicRecord({ attempts: [{ code: "MATH 1151", grade: "F", term: "243" }], marked: ["math1151", "CSE 1111"] });
  const all = courseStates(record, catalog, aliases);
  assert.equal(all["MATH 1151"].state, "failed");
  assert.deepEqual([all["CSE 1111"].state, all["CSE 1111"].marked, completedCredits(all)], ["done", true, 3]);
});

test("record: a new load shows what is new and what changed", () => {
  const before = courseStates(cleanAcademicRecord({ marked: ["CSE 1110"], attempts: [
    { term: "243", code: "CSI 121", grade: "C+" }, { term: "251", code: "CSE 1115", status: "running" }] }), catalog, aliases);
  const after = states();
  assert.deepEqual(changedStates(before, after), { "CSE 1110": "new", "MATH 1151": "new", "ENG 1011": "new", "CSE 1115": "changed", "PHY 2105": "new", "BDS 1201": "new", "CSE 2215": "new" });
  assert.deepEqual(changedStates(after, after), {});
});

test("record: running courses that My courses does not have", () => {
  const record = cleanAcademicRecord({ attempts: readAttempts(pageRows()) });
  const mine = (term, order) => runningElsewhere(record, courseStates(record, catalog, aliases), { term, order });
  assert.deepEqual(mine("263", ["CSE 2215", "MATH 1151"]), ["CSE 1115"]);
  assert.deepEqual(mine("", []).length, 3);
  assert.deepEqual(mine("271", []), [], "My courses is about another trimester");
});

test("UCAM's program names", () => {
  assert.equal(programFromUcam("BSCSE"), "BSCSE-current");
  assert.equal(programFromUcam("B.Pharm"), "BPHARM");
  assert.equal(programFromUcam("BSECO", "251"), "BSECO-231");
  assert.equal(programFromUcam("BSECO", "263"), "BSECO-263");
  assert.equal(programFromUcam("BSECO"), "");
  assert.equal(programFromUcam("constructor"), "");
  assert.equal(isCourseHistory("https://ucam.uiu.ac.bd/Student/StudentCourseHistory.aspx?mmi=1"), true);
  assert.equal(isCourseHistory("https://ucam.uiu.ac.bd/Student/StudentHome.aspx"), false);
});

/* ---------- Can I take it, and what is missing ---------- */

const course = (prerequisites, prerequisiteNote = "") => ({ name: "x", prerequisites, prerequisiteNote });
const can = (code, item, credits = 7) => eligibility(code, item, states(), credits);

test("eligibility: done, running, possible, waiting for a running course, and locked", () => {
  assert.equal(can("CSE 1110", course(["None"])).kind, "done");
  assert.equal(can("CSE 1115", course(["CSE 1111"])).text, "Done, retaking");
  assert.equal(can("CSE 2215", course(["CSE 1111"])).kind, "running");
  assert.deepEqual(can("CSE 1112", course(["CSE 1111"])), { kind: "open", label: "Can take", text: "You can take it." });
  assert.equal(can("CSE 1112", course(["None"])).kind, "open");
  assert.deepEqual(can("CSE 2217", course(["CSE 2215", "CSE 1111"])), { kind: "after", label: "After CSE 2215", text: "You can take it after you pass CSE 2215." });
  assert.deepEqual(can("CSE 9000", course(["CSE 2215", "PHY 2105", "ENG 1011"])),
    { kind: "locked", label: "Needs ENG 1011 +1", text: "Needs ENG 1011 and PHY 2105." }, "a failed or dropped course does not count");
  assert.equal(can("PHY 2105", course(["None"])).text, "Failed before. You can take it.");
  assert.equal(can("PHY 2105", course(["CSE 9999"])).text, "Failed before. Needs CSE 9999.");
  assert.equal(can("ART 1000", course([])).kind, "unknown");
  assert.match(can("ART 1000", { ...course([]), prerequisiteNote: "Permission of the department" }).text, /has additional requirements/);
  for (const code of ["CSE 1111", "CSE 2215", "CSE 9999"]) assert.match(can("CSE 1112", course([code], "Or another course.")).text, /additional requirements/);
});

test("eligibility: a minimum of completed credits", () => {
  assert.deepEqual(["MINIMUM 85 credits", "MINIMUM COMPLETED CREDIT 70", "Major declaration required; at least 84 completed credits (EEE notice, Nov 2026).",
    "Completion of all credits except CSE 3542.", "Thesis option (6 credits).", "Minimum grade in CSE 1111", ""].map(creditMinimum), [85, 70, 84, null, null, null, null]);
  assert.equal(can("CSE 4000A", course([], "MINIMUM 85 credits")).text, "Needs 85 completed credits, you have 7.");
  assert.equal(can("CSE 4000A", course([], "MINIMUM 85 credits"), 90).text, "You can take it.");
  assert.equal(can("CSE 4000B", course(["CSE 9999"], "At least 85 completed credits.")).text, "Needs CSE 9999; needs 85 completed credits, you have 7.");
  assert.match(can("EEE 4901", course([], "Major declaration required; at least 84 completed credits."), 90).text, /You can take it\. Check its additional requirements/);
});

test("lists show a failed course as failed, and nothing when prerequisites are unknown", () => {
  assert.deepEqual(courseMark("PHY 2105", course(["None"]), states(), 7), { kind: "failed", label: "Failed" });
  assert.deepEqual(courseMark("CSE 1112", course(["None"]), states(), 7), { kind: "open", label: "Can take" });
  assert.equal(courseMark("ART 1000", course([]), states(), 7), null);
});

const program = {
  categories: [{ name: "Electives", choose: 2, courses: ["ECO 4101", "SOC 4101"] }, { name: "Major", groups: [{ name: "A", courses: ["MKT 1"] }] }],
  plan: [["CSE 1110", "CSE 1111", "ENG 1011"], ["CSE 1115", "MATH 1151", "PHY 2105"], ["CSE 1112", "@Electives", "@Major"], ["CSE 2217", "@Electives"]]
};

test("missing courses: skipped, failed and dropped ones, not the running or retaken ones", () => {
  assert.deepEqual(missingCourses(program, states(), 2), { courses: ["ENG 1011", "PHY 2105"], picks: [] });
  assert.deepEqual(missingCourses(program, states(), 4), { courses: ["ENG 1011", "PHY 2105", "CSE 1112", "CSE 2217"], picks: [{ category: "Electives", count: 2 }] });
  const more = { ...states(), "ECO 4101": { state: "done" } };
  assert.deepEqual(missingCourses(program, more, 4).picks, [{ category: "Electives", count: 1 }]);
  assert.deepEqual(missingCourses({ categories: [] }, states(), 3), { courses: [], picks: [] });
});

test("the plan is compared up to the trimester the student has reached", () => {
  assert.equal(reachedTrimesters(program, states(), "261", "263"), 3);
  assert.equal(reachedTrimesters(program, states(), "201", "263"), 4, "never past the end of the plan");
  assert.equal(reachedTrimesters(program, states(), "", "263"), 2, "without a batch: at least half of a trimester is done or running");
  assert.equal(reachedTrimesters({ ...program, termName: "semester" }, states(), "261", "263"), 2);
  assert.equal(reachedTrimesters(program, {}, "271", "263"), 0, "a batch that has not started");
});

test("suggestions follow the plan and leave out what is locked, planned or not offered", () => {
  const rules = { "CSE 2217": ["CSE 2215"], "PHY 2105": ["CSE 9999"] };
  const statusOf = code => can(code, course(rules[code] ?? ["None"]));
  assert.deepEqual(suggestedCourses(program, states(), { statusOf }), ["ENG 1011", "CSE 1112", "CSE 2217"]);
  assert.deepEqual(suggestedCourses(program, states(), { statusOf, planned: ["ENG 1011"], offered: ["CSE 1112"] }), ["CSE 1112"]);
  assert.deepEqual(suggestedCourses(program, states(), { statusOf, limit: 1 }), ["ENG 1011"]);
  assert.deepEqual(suggestedCourses({ categories: [], plan: [["BDS 1201"]] }, states(), { statusOf }), [], "its grade is not clear yet");
});

test("results wait for the review, keep marks, and save the program only when asked", async () => {
  const { send, state } = testService({}, { now: () => 5 });
  const results = { program: "BSCSE", batch: "243", degreeCredits: 138, attempts: readAttempts(pageRows()) };
  assert.equal((await send({ type: "SAVE_CAPTURE", capture: { kind: "results", attempts: [] } })).ok, false);
  assert.equal((await send({ type: "SAVE_CAPTURE", capture: { status: "ok", kind: "results", ...results, name: "Not kept" } })).ok, true);
  assert.deepEqual(state.pendingImport, { kind: "results", ...results });
  assert.deepEqual(cleanCapture(state.pendingImport), state.pendingImport);

  await Promise.all([send({ type: "MARK_DONE", code: "cse1112", done: true }), send({ type: "MARK_DONE", code: "ENG 1013", done: true })]);
  assert.equal((await send({ type: "SAVE_RESULTS", results, source: "ucam" })).ok, true);
  assert.deepEqual(state.academicRecord, { ...results, source: "ucam", loadedAt: 5, marked: ["CSE 1112", "ENG 1013"] });
  assert.equal(state.studentProfile, undefined);
  await send({ type: "MARK_DONE", code: "CSE 1112", done: false });
  assert.deepEqual(state.academicRecord.marked, ["ENG 1013"]);
  await send({ type: "SAVE_RESULTS", results, source: "paste", profile: { program: "BSCSE-current", batch: "243" } });
  assert.deepEqual(state.studentProfile, { program: "BSCSE-current", batch: "243", major: "" });
  state.studentProfile.major = "software";
  await send({ type: "SAVE_RESULTS", results, source: "paste", profile: { program: "BSCSE-current", batch: "251" } });
  assert.deepEqual(state.studentProfile, { program: "BSCSE-current", batch: "251", major: "software" }, "loading results keeps the major");
  assert.equal((await send({ type: "SAVE_RESULTS", results, source: "email" })).ok, false);
  assert.equal((await send({ type: "MARK_DONE", code: "" })).ok, false);
});
