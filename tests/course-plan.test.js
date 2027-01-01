import assert from "node:assert/strict";
import test from "node:test";
import { addToPlan, cleanPlan, cleanTaken, mergeTaken, planSource, removeFromPlan } from "../src/shared/course-plan.js";
import { advisingColumns, cleanCapture, isOpenRequest, isPreAdvising, isUcamHome } from "../src/shared/ucam-page.js";
import { testService } from "./helpers.js";

const taken = { term: "271", courses: [
  { code: "CSE 4451", title: "Human Computer Interaction", credits: 3 }, { code: "cse4889", title: "Machine Learning", credits: 3 },
  { code: "CSE 4451", title: "Again", credits: 1 }, { code: "Total", title: "", credits: 6 }, { code: "CSE 9999", title: "Special Topics", credits: NaN }
] };
const plan = codes => addToPlan(cleanPlan(), codes.map((code, index) => ({ code, index })));

test("keeps a plan with its trimester, and gives an empty one for broken data", () => {
  assert.deepEqual(cleanPlan(), { term: "", order: [], courses: {} });
  assert.deepEqual(cleanPlan({ term: "271", order: [] }).term, "", "an empty plan has no trimester");
  assert.deepEqual(cleanPlan({ term: "9", order: ["cse 1111", 5], courses: { "CSE 1111": { title: " A  B ", credits: "3", taken: 1 } } }),
    { term: "", order: ["CSE 1111"], courses: { "CSE 1111": { title: "A B", credits: null, taken: false } } });
});

test("removed courses go back to their place, with the trimester", () => {
  const { plan: full } = mergeTaken(cleanPlan(), cleanTaken(taken));
  const { plan: rest, removed } = removeFromPlan(full, full.order);
  assert.deepEqual(rest, cleanPlan());
  assert.deepEqual(addToPlan(rest, removed), full);
  assert.deepEqual(addToPlan(full, [{ code: "ENG 1011" }]).order, ["ENG 1011", "CSE 4451", "CSE 4889", "CSE 9999"]);
});

test("reads only usable courses, each once", () => {
  assert.deepEqual(cleanTaken(taken).courses.map(({ code, title, credits }) => [code, title, credits]),
    [["CSE 4451", "Human Computer Interaction", 3], ["CSE 4889", "Machine Learning", 3], ["CSE 9999", "Special Topics", null]]);
  assert.equal(cleanTaken({ courses: [{ code: "SL" }] }), null);
  assert.equal(cleanTaken(null), null);
});

test("courses planned by hand stay unless the student removes them", () => {
  const before = plan(["ENG 1011", "CSE 4889"]);
  const kept = mergeTaken(before, cleanTaken(taken));
  assert.deepEqual(kept.plan.order, ["CSE 4451", "CSE 4889", "CSE 9999", "ENG 1011"]);
  assert.equal(kept.plan.term, "271");
  assert.deepEqual(kept.courses.map(course => course.status), ["new", "same", "new"]);
  assert.deepEqual(kept.missing, ["ENG 1011"]);
  assert.deepEqual(kept.plan.order.map(code => kept.plan.courses[code].taken), [true, true, true, false]);
  assert.deepEqual(mergeTaken(before, cleanTaken(taken), { removeMissing: true }).plan.order, ["CSE 4451", "CSE 4889", "CSE 9999"]);
});

test("a plan for another trimester is replaced", () => {
  const old = cleanPlan({ term: "263", order: ["CSE 4889", "ENG 1011"] });
  const { plan: next, missing, replaces, courses } = mergeTaken(old, cleanTaken(taken));
  assert.equal(replaces, "263");
  assert.deepEqual(missing, []);
  assert.deepEqual(next.order, ["CSE 4451", "CSE 4889", "CSE 9999"]);
  assert.deepEqual(courses.map(course => course.status), ["new", "new", "new"]);
});

test("tells the two lists of Pre Advising apart by the words in their headers, wherever the columns are", () => {
  assert.deepEqual(advisingColumns(["SL", "Code", "Title", "Credits", "Grade", "Group", "Offered trimester"]), { list: "taken", code: 1, title: 2, credits: 3 });
  assert.deepEqual(advisingColumns(["Course Title", "Grade", "Course Code"]), { list: "taken", code: 2, title: 0, credits: -1 });
  assert.deepEqual(advisingColumns(["SL", "Code", "Title", "Credits", "Group", "Offered trimester", "Mandatory", "Action", "Section"]),
    { list: "offered", code: 1, title: 2, credits: 3 });
  assert.deepEqual(advisingColumns(["Sl. No", "Course Code", "Course Title", "Credit", "Status", "Remarks", "Action"]),
    { list: "offered", code: 1, title: 2, credits: 3 }, "Course Open Request");
  assert.equal(advisingColumns(["Code", "Title", "Credits"]), null);
  assert.equal(advisingColumns(["Day", "Time"]), null);
  assert.equal(isPreAdvising("https://ucam.uiu.ac.bd/Student/PreAdvising.aspx?mmi=1"), true);
  assert.equal(isPreAdvising("https://ucam.uiu.ac.bd/Student/PreAdvisingRetake.aspx"), false);
  assert.equal(isUcamHome("https://ucam.uiu.ac.bd/Student/PreAdvising.aspx"), false);
  assert.equal(isOpenRequest("https://ucam.uiu.ac.bd/Registration/CourseOpenRequestStudent.aspx?mmi=1"), true);
  assert.equal(isOpenRequest("https://ucam.uiu.ac.bd/Student/PreAdvising.aspx"), false);
});

test("taken courses captured on UCAM wait for the review", async () => {
  const { send, state } = testService();
  assert.equal((await send({ type: "SAVE_CAPTURE", capture: { kind: "plan", courses: [] } })).ok, false);
  assert.equal((await send({ type: "SAVE_CAPTURE", capture: { status: "ok", kind: "plan", ...taken } })).ok, true);
  assert.deepEqual(state.pendingImport, { kind: "plan", ...cleanTaken(taken) });
  assert.deepEqual(cleanCapture(state.pendingImport), state.pendingImport);
});

test("a planned course says where it came from", () => {
  const { plan: merged } = mergeTaken(plan(["MATH 1151"]), cleanTaken(taken));
  assert.deepEqual(["CSE 4451", "MATH 1151"].map(code => planSource(merged.courses[code])), ["Imported from UCAM", "Added manually"]);
});
