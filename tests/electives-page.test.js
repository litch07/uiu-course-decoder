import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { listFigures } from "../src/shared/progress-page.js";
import { ALL, choiceCount, electiveChoices, electiveFigures, electiveParts, isListed, offeredNote, startChoice } from "../src/shared/electives-page.js";

const program = {
  majors: { word: "Major", items: { net: "Networks", data: "Data" } },
  categories: [
    { name: "Core", courses: ["A 1"] },
    { name: "Major", groups: [{ major: "net", name: "Compulsory", courses: ["A 2"] }, { major: "net", name: "Electives", courses: ["A 3", "A 9"] }, { major: "data", courses: ["A 3", "A 4"] }] },
    { name: "General", optional: true, courses: ["B 1", "B 2"] }
  ]
};
const catalog = Object.fromEntries(["A 1", "A 2", "A 3", "A 4", "B 1", "B 2"].map(code => [code, { name: code }]));

test("all majors come first, then each major, then the lists for everyone", () => {
  const choices = electiveChoices(program, catalog, "data");
  assert.deepEqual(choices.map(choice => [choice.title, choiceCount(choice), choice.isMajor, choice.mine]),
    [["All majors", 3, false, false], ["Networks", 2, true, false], ["Data", 2, true, true], ["General", 2, false, false]]);
  assert.deepEqual(choices[1].parts, [{ title: "Major, compulsory", courses: ["A 2"] }, { title: "Major, electives", courses: ["A 3"] }]);
  assert.deepEqual(choices[2].parts, [{ title: "", courses: ["A 3", "A 4"] }]);
});

test("a program without majors has only its lists", () => {
  const { majors, ...plain } = program;
  const choices = electiveChoices({ ...plain, categories: [program.categories[2]] }, catalog);
  assert.deepEqual(choices.map(({ key, title }) => [key, title]), [["list/General", "General"]]);
  assert.equal(startChoice(choices), "list/General");
  assert.equal(startChoice([]), "");
});

test("the page starts with my major, or with the list that was asked for", () => {
  assert.equal(startChoice(electiveChoices(program, catalog, "data")), "data");
  assert.equal(startChoice(electiveChoices(program, catalog)), ALL);
  assert.equal(startChoice(electiveChoices(program, catalog, "data"), "Major"), "data");
  assert.equal(startChoice(electiveChoices(program, catalog), "Major"), ALL);
  assert.equal(startChoice(electiveChoices(program, catalog, "data"), "General"), "list/General");
  assert.equal(startChoice(electiveChoices(program, catalog), "Gone"), ALL);
});

test("what can be taken now comes first and what is done comes last", () => {
  const choice = { parts: [{ title: "", courses: ["done", "locked", "later", "open"] }] };
  const facts = { states: { done: { state: "done" } }, statusOf: code => ({ kind: code === "locked" ? "locked" : "open" }), listed: code => code !== "later" };
  assert.deepEqual(electiveParts(choice, facts)[0].courses, ["open", "locked", "later", "done"]);
  assert.deepEqual(electiveParts(choice, facts, true)[0].courses, ["open", "locked", "done"]);
  assert.deepEqual(electiveParts(choice, { ...facts, listed: () => null }, true), []);
});

test("the top says how many electives are done, and how many can be taken", () => {
  const choosing = { ...program, categories: [program.categories[0], { ...program.categories[1], choose: 2 }, { ...program.categories[2], choose: 1 }] };
  const choices = electiveChoices(choosing, catalog);
  const facts = { states: { "B 1": { state: "done" } }, statusOf: code => ({ kind: code === "A 3" ? "locked" : "open" }), listed: code => code !== "A 4" };
  assert.deepEqual(electiveFigures(choosing, choices, facts, { known: true }).map(({ value, text }) => [value, text]),
    [["0 of 2 completed", "Major"], ["1 of 1 completed", "General"], ["3 courses", "with no prerequisite missing"]]);
  const running = { ...facts, states: { ...facts.states, "A 4": { state: "running" } } };
  const figures = electiveFigures(choosing, choices, running, { known: true });
  assert.deepEqual(figures[0], { value: "0 of 2 completed", text: "Major (1 running)" });
  assert.deepEqual(figures.slice(0, 2), listFigures(choosing, running.states));
  assert.deepEqual(electiveFigures(choosing, choices, facts, { known: true, offeredIn: "271" }).at(-1), { value: "2 courses", title: "Available courses", text: "offered in Spring 2027, no prerequisite missing" });
  assert.deepEqual(electiveFigures(choosing, choices, facts, { known: false, offeredIn: "271" }).map(({ value, text }) => [value, text]),
    [["3 electives", "required"], ["5 electives", "available"], ["4 courses", "offered in Spring 2027"]]);
  assert.equal(electiveFigures(choosing, choices, { ...facts, draft: ["A 2"] }, { known: false })[0].planned, 1);
  assert.deepEqual(electiveFigures({ categories: [] }, [], facts, { known: false }), []);
});

test("a course runs, does not run, or nothing is known", () => {
  const offering = { term: "271", complete: true, courses: ["A 3"] };
  assert.equal(isListed(offering, "A 3", "271"), true);
  assert.equal(isListed(offering, "A 4", "271"), false);
  assert.equal(isListed(offering, "A 4", "272"), null);
  assert.equal(isListed(null, "A 4", "271"), null);
  // A full list for the planned trimester says only what it lacks. Otherwise a listed course says so.
  assert.equal(offeredNote(offering, "A 3", "271"), "");
  assert.equal(offeredNote({ ...offering, complete: false }, "A 3", "271"), "Offered in Spring 2027");
  assert.equal(offeredNote(offering, "A 3", "272"), "Offered in Spring 2027");
  assert.equal(offeredNote(offering, "A 4", "272"), "");
  assert.equal(offeredNote(null, "A 3", "271"), "");
});

test("every list of every program has a name of its own and courses", () => {
  const read = path => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
  const courses = read("courses.json");
  const programs = read("data/programs.json");
  for (const [name, value] of Object.entries(programs.programs ?? programs)) {
    for (const major of ["", ...Object.keys(value.majors?.items ?? {})]) {
      const choices = electiveChoices(value, courses.courses ?? courses, major);
      assert.equal(new Set(choices.map(({ key }) => key)).size, choices.length, name);
      for (const choice of choices) assert.ok(choiceCount(choice), `${name}: ${choice.title}`);
      assert.equal(choices.filter(({ mine }) => mine).length, major ? 1 : 0, `${name}: ${major}`);
    }
  }
});
