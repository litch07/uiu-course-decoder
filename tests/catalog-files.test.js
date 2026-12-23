import assert from "node:assert/strict";
import test from "node:test";
import { buildAll, buildCourses, buildOfferings, buildPrograms, coursesInNoProgram, findChecks, programPage, readSource } from "../scripts/catalog-files.js";
import { readText } from "../scripts/data-files.js";

const source = () => ({
  departments: {
    cse: { title: "Computing", prefixes: ["CSE"], courses: {
      "CSE 1002": { name: "Programming", credits: 3, prerequisites: ["CSE 1001"], prerequisiteNote: "Take it early" },
      "CSE 1001": { name: "Computers", credits: 1 },
      "CSE 4001": { name: "Robots", credits: 3 }, "CSE 4002": { name: "Games", credits: 3 }
    } },
    general: { title: "Shared", prefixes: ["ENG"], courses: { "ENG 1011": { name: "English I", credits: 3 } } }
  },
  exams: { sources: [], courses: { "CSE 1002": ["Day 4", "T2"], "ENG 1011": ["Day 1"] } },
  programs: {
    "BSCSE-current": {
      curriculum: "Made up", source: "https://example.com/plan", checked: "2026-12-22", gaps: ["Something is missing"], credits: 10,
      categories: [
        { name: "Core", credits: 4, courses: ["CSE 1001", "CSE 1002"] }, { name: "Language", credits: 3, courses: ["ENG 1011"] },
        { name: "Electives", credits: 3, choose: 1, groups: [{ name: "Fun", courses: ["CSE 4001", "CSE 4002"] }] }
      ],
      plan: [["CSE 1001", "ENG 1011"], ["CSE 1002", "@Electives"]], planCredits: [4, 6],
      prerequisites: { "CSE 1002": { prerequisites: ["CSE 1001", "ENG 1011"], source: "https://example.com/rules" } }
    }
  },
  offerings: {
    "263-BSCSE": { programs: ["BSCSE-current"], term: "263", complete: true, published: "2026-09", source: "https://example.com/263", courses: ["CSE 1001"] },
    "271-BSCSE": { programs: ["BSCSE-current"], term: "271", complete: true, published: "2026-12", source: "https://example.com/271",
      courses: ["CSE 1001", "CSE 1002", "ENG 1011", "CSE 4001"], plan: { "CSE 1002": 1 }, notes: { "CSE 4001": "Offered in alternate trimesters" } }
  },
  leftovers: {}
});
const checksOf = data => findChecks("BSCSE-current", data.programs["BSCSE-current"], buildOfferings(data)["BSCSE-current"], buildCourses(data));

test("department files, exam days and program rules make the catalog the extension reads", () => {
  assert.deepEqual(buildCourses(source()), {
    "CSE 1001": { name: "Computers", credits: 1, examDay: "", examSlot: "", prerequisites: [] },
    "CSE 1002": {
      name: "Programming", credits: 3, examDay: "Day 4", examSlot: "T2", prerequisites: ["CSE 1001"], prerequisiteNote: "Take it early",
      prerequisiteVariants: { "BSCSE-current": { prerequisites: ["CSE 1001", "ENG 1011"], source: "https://example.com/rules" } }
    },
    "CSE 4001": { name: "Robots", credits: 3, examDay: "", examSlot: "", prerequisites: [] },
    "CSE 4002": { name: "Games", credits: 3, examDay: "", examSlot: "", prerequisites: [] },
    "ENG 1011": { name: "English I", credits: 3, examDay: "Day 1", examSlot: "", prerequisites: [] }
  });
  assert.equal(Object.keys(buildCourses(source()))[0], "CSE 1001", "sorted by code");
});

test("mistakes in the source files stop the build with the file name", () => {
  const broken = (change, message) => { const data = source(); change(data); assert.throws(() => buildAll(data), message); };
  broken(d => { d.departments.general.courses["CSE 9999"] = { name: "Lost" }; }, /general\.json: CSE 9999 does not belong here/);
  broken(d => { d.departments.general.prefixes.push("CSE"); }, /CSE already belongs to cse\.json/);
  broken(d => { d.departments.cse.courses.CSE1003 = { name: "Typed badly" }; }, /write "CSE1003" as "CSE 1003"/);
  broken(d => { d.departments.cse.courses["CSE 1001"].credit = 1; }, /unknown field "credit"/);
  broken(d => { d.exams.courses["CSE 7777"] = ["Day 1"]; }, /exam-days\.json: CSE 7777/);
  broken(d => { d.programs["BSCSE-current"].plan[0].push("@Labs"); }, /no category has that name/);
  broken(d => { d.programs.Other = d.programs["BSCSE-current"]; }, /program key/);
  broken(d => { delete d.programs["BSCSE-current"].source; }, /"source" is missing/);
  broken(d => { d.offerings["271-BSCSE"].term = "272"; }, /start with its term code/);
  broken(d => { d.offerings["271-BSCSE"].plan["CSE 4002"] = 3; }, /CSE 4002 is not in "courses"/);
});

test("the newest offering is used, and program data leaves out the prerequisite rules", () => {
  const offering = buildOfferings(source())["BSCSE-current"];
  assert.equal(offering.term, "271");
  assert.equal(offering.programs, undefined);
  assert.equal(buildPrograms(source())["BSCSE-current"].prerequisites, undefined);
});

test("a complete program has nothing to check", () => assert.deepEqual(checksOf(source()), []));

test("the check finds gaps in plans, credits, offerings and prerequisites", () => {
  const found = change => { const data = source(); change(data, data.programs["BSCSE-current"]); return checksOf(data).map(check => check.type); };
  assert.deepEqual(found(d => { Object.assign(d.offerings["271-BSCSE"], { courses: ["CSE 1001", "CSE 1002"], notes: {} }); }), ["not-offered"]);
  assert.deepEqual(found(d => { Object.assign(d.offerings["271-BSCSE"], { courses: ["CSE 1001", "CSE 1002"], notes: {}, complete: false }); }), [], "a partial list proves nothing");
  assert.deepEqual(found((d, p) => { p.categories[2].groups[0].courses = ["CSE 4002"]; }), ["unlisted"]);
  assert.deepEqual(found((d, p) => { p.categories[2].groups[0].courses.push("CSE 9999"); }), ["unknown"]);
  assert.deepEqual(found((d, p) => { p.plan = [["CSE 1001"], ["CSE 1002", "@Electives"]]; }), ["unplaced", "credits", "credits"]);
  assert.deepEqual(found((d, p) => { p.plan = [["CSE 1001", "CSE 1002"], ["ENG 1011", "@Electives"]]; }), ["order", "order"]);
  assert.deepEqual(found((d, p) => { p.prerequisites["CSE 1002"].prerequisites = ["MAT 1001"]; }), ["outside"]);
});

test("a list shared by two programs does not report the other program's courses", () => {
  const data = source();
  const program = data.programs["BSCSE-current"];
  program.categories[2].groups[0].courses = ["CSE 4002"];
  const partner = { categories: [{ name: "Other", courses: ["CSE 4001"] }] };
  assert.deepEqual(findChecks("BSCSE-current", program, buildOfferings(data)["BSCSE-current"], buildCourses(data), [partner]), []);
});

test("courses in no program are found", () => {
  const data = source();
  data.departments.cse.courses["CSE 5000"] = { name: "Forgotten" };
  assert.deepEqual(coursesInNoProgram(data.programs, buildCourses(data)), ["CSE 5000"]);
});

test("a remark about UIU's documents is on the page and never in the built catalog", () => {
  const data = source();
  data.departments.cse.courses["CSE 4001"].remark = "The website prints another name.";
  const { files } = buildAll(data);
  assert.doesNotMatch(files["courses.json"], /remark|another name/);
  assert.match(files["catalog/pages/BSCSE-current.md"], /## Remarks on UIU's documents\n\n- CSE 4001: The website prints another name\./);
});

test("the page shows the plan with what is offered, the choices and the open points", () => {
  const data = source();
  const page = programPage("BSCSE-current", data.programs["BSCSE-current"], buildOfferings(data)["BSCSE-current"], buildCourses(data), [{ text: "Look here." }]);
  assert.match(page, /### Trimester 2 \(6 credits\)/);
  assert.match(page, /\| CSE 1002 \| Programming \| 3 \| CSE 1001, ENG 1011\. Take it early \| Listed, as trimester 1 \|/);
  assert.match(page, /One course from Electives/);
  assert.match(page, /\| CSE 4001 \| Robots \| 3 \|  \| Listed, offered in alternate trimesters \|/);
  assert.match(page, /\| CSE 4002 \| Games \| 3 \|  \| Not listed \|/);
  assert.match(page, /- Something is missing/);
  assert.match(page, /- Look here\./);
});

test("the built files in the repository match catalog/", () => {
  for (const [path, text] of Object.entries(buildAll(readSource()).files)) assert.equal(readText(path), text, path + " is out of date: run node scripts/build-catalog.js");
});
