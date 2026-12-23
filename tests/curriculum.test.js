import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cleanOfferings, cleanPrograms, coursePlace, listedElsewhere, offeringStatus, pickText, programCourses, programSections, usedIn
} from "../src/shared/curriculum.js";

const file = name => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));
const courses = { "A 1": { credits: 3 }, "A 2": { credits: 1 }, "A 3": { credits: 3 }, "A 4": { credits: 3 }, "A 5": { credits: 3 } };
const program = {
  categories: [{ name: "Core", credits: 7, courses: ["A 1", "A 2", "A 5"] },
    { name: "Electives", credits: 6, choose: 2, groups: [{ name: "Networks", courses: ["A 3"] }, { name: "Data", courses: ["A 3", "A 4"] }] }],
  plan: [["A 1", "@Electives", "@Electives"], ["A 2"]]
};

test("shows trimesters first, then electives and what the plan leaves out", () => {
  const [one, two, core, electives] = programSections(program, courses);
  assert.deepEqual([one.title, one.credits, one.courses, one.picks], ["Trimester 1", 9, ["A 1"], [{ category: "Electives", text: "2 courses from Electives" }]]);
  assert.deepEqual([two.title, two.credits], ["Trimester 2", 1]);
  assert.deepEqual([core.title, core.courses, core.fold], ["Core, not in the plan", ["A 5"], false]);
  assert.deepEqual([electives.title, electives.choose, electives.fold], ["Electives", 2, true]);
  assert.deepEqual([...programCourses(program)].sort(), ["A 1", "A 2", "A 3", "A 4", "A 5"]);
  assert.equal(pickText("Electives", program), "One course from Electives");
  assert.equal(pickText("Core", program), "One group from Core");
});

test("shows categories when no plan is published", () => {
  const sections = programSections({ categories: program.categories }, courses);
  assert.deepEqual(sections.map(({ title, fold }) => [title, fold]), [["Core", false], ["Electives", false]]);
});

test("names the place of a course", () => {
  assert.equal(coursePlace(program, "A 2"), "Trimester 2");
  assert.equal(coursePlace({ ...program, termName: "semester" }, "A 2"), "Semester 2");
  assert.equal(coursePlace(program, "A 4"), "Electives, Data");
  assert.equal(coursePlace(program, "A 3"), "Electives", "in two groups");
  assert.equal(coursePlace(program, "A 9"), "");
  assert.deepEqual(usedIn({ MDS: program, MSJ: { categories: [] } }, "A 1"), [{ program: "MDS", place: "Trimester 1" }]);
});

test("says that a course is not offered only from a complete list that is not out of date", () => {
  const offering = { term: "271", complete: true, courses: ["A 1"], plan: { "A 1": 2 }, notes: { "A 1": "Offered in alternate trimesters" } };
  assert.deepEqual(offeringStatus(offering, "A 1", "272"), { listed: true, text: "Offered in Spring 2027", note: "Offered in alternate trimesters" });
  assert.deepEqual(offeringStatus(offering, "A 2", "263"), { listed: false, text: "Not in the Spring 2027 list", note: "" });
  assert.equal(offeringStatus(offering, "A 2", "272"), null);
  assert.equal(offeringStatus({ ...offering, complete: false }, "A 2", "263"), null);
  assert.equal(offeringStatus(undefined, "A 2", "263"), null);
  assert.equal(listedElsewhere(program, offering, "A 1"), "The Spring 2027 list has it in trimester 2.");
  assert.equal(listedElsewhere(program, offering, "A 2"), "");
});

test("drops programs and offerings that cannot be shown", () => {
  assert.deepEqual(cleanPrograms({ MDS: program, MSJ: { categories: [{ name: "x", courses: [5] }] }, EDS: { categories: [], plan: "x" }, OTHER: program }), { MDS: program });
  assert.deepEqual(cleanOfferings({ MDS: { term: "x", courses: [] }, MSJ: null }), {});
  assert.deepEqual(cleanPrograms(null), {});
});

test("the shipped data is complete: 19 programs, and BSCSE's plan adds up to 141 credits in 12 trimesters", () => {
  const programs = cleanPrograms(file("data/programs.json"));
  const raw = file("data/offerings.json");
  assert.equal(Object.keys(programs).length, 19);
  assert.deepEqual(Object.keys(cleanOfferings(raw)), Object.keys(raw));
  const trimesters = programSections(programs["BSCSE-current"], file("courses.json")).filter(section => section.title.startsWith("Trimester"));
  assert.deepEqual(trimesters.map(section => section.credits), [9, 10, 11, 11, 13, 11, 11, 12, 13, 12, 14, 14]);
  assert.equal(trimesters.reduce((sum, section) => sum + section.credits, 0), programs["BSCSE-current"].credits);
});
