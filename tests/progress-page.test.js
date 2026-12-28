import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cleanPrograms } from "../src/shared/curriculum.js";
import { cardProgress, creditCard, currentCard, degreeBars, degreeCards, leftSoFar, resultFigures } from "../src/shared/progress-page.js";
import { cleanAcademicRecord } from "../src/shared/record.js";

const file = name => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));
const programs = cleanPrograms(file("data/programs.json"));
const done = (...codes) => Object.fromEntries(codes.flat().map(code => [code, { state: "done", credits: 3 }]));

const program = {
  credits: 141, majors: { word: "Major", items: { data: "Data", net: "Networks" } },
  categories: [{ name: "Core", courses: ["A 1", "A 2", "A 3", "A 4"] }, { name: "Project", after: "after trimester 4", courses: ["P 1"] },
    { name: "Electives", choose: 3, groups: [{ major: "data", name: "Compulsory", needs: 1, courses: ["D 1"] }, { major: "data", name: "Electives", needs: 1, courses: ["D 2", "D 3"] }, { major: "net", name: "Compulsory", needs: 1, courses: ["N 1"] }] }],
  plan: [["A 1", "A 2"], ["A 3", "@Electives"], ["A 4", "@Electives"], ["@Electives"]]
};
/** [title, [course or the text of an open place]] */
const cards = (states, options, value = program) => degreeCards(value, states, {}, options).map(({ title, items }) => [title, items.map(({ code, text }) => code ?? text)]);
const place = "One course from Electives";

test("the credits card says what is counted and never that the degree is complete", () => {
  const record = cleanAcademicRecord({ degreeCredits: 141, attempts: [{ code: "A 1000", grade: "A" }] });
  const states = { "A 1": { state: "done", credits: 44 }, "A 2": { state: "running", credits: 13 } };
  const card = creditCard({ record, states, completed: 44, program });
  assert.equal(card.title, "44 of 141 credits done");
  assert.deepEqual([card.more, card.text], ["13 more running", ""], "only ticked courses need a word about where the credits come from");
  assert.equal(card.note, "");
  assert.equal(Math.round(card.done * 100), 31);
  assert.equal(Math.round(card.running * 100), 9);
  const over = creditCard({ record, states, completed: 150, program });
  assert.deepEqual([over.done, over.running], [1, 0]);
  assert.match(creditCard({ record: { ...record, degreeCredits: 138 }, states, completed: 44, program }).note, /^UCAM says 138 credits and this program has 141/);
});

test("ticked courses are named as such, and without a total there is no bar", () => {
  const record = cleanAcademicRecord({ marked: ["A 1000"] });
  const card = creditCard({ record, states: { "A 1000": { state: "done", marked: true, credits: 1 } }, completed: 1 });
  assert.deepEqual(card, { title: "1 credit done", done: null, running: null, more: "", text: "Counted from 1 course you ticked.", note: "" });
});

test("the line under the credits counts what is left up to now", () => {
  assert.equal(leftSoFar(program, { "A 1": { state: "done" }, "A 2": { state: "failed" } }, 2), "Trimesters 1 to 2: 3 courses still to complete");
  assert.equal(leftSoFar(program, done("A 1", "A 2"), 1), "Trimester 1: nothing left");
  assert.equal(leftSoFar(program, {}, 0), "", "an unknown trimester claims nothing");
});

test("the numbers of Results: what is open up to now and the lists, or what the program asks for", () => {
  const figures = (...args) => resultFigures(...args).map(({ value, text, warning = false }) => [value, text, warning]);
  const some = done("A 1", "A 2", "D 1");
  assert.deepEqual(figures(program, { states: some, known: true, count: 2, major: "data" }),
    [["1 open", "in trimesters 1 to 2", true], ["1 of 3", "Electives; Data, compulsory: 1 of 1; Data, electives: 0 of 1", false]]);
  assert.deepEqual(figures(program, { states: done("A 1", "A 2"), known: true, count: 1 })[0], ["Nothing open", "in trimester 1", false]);
  assert.deepEqual(figures(program, { states: some, known: true }).map(([value]) => value), ["1 of 3"], "an unknown trimester claims nothing");
  assert.deepEqual(figures(program, { states: {}, known: false }), [["141 credits", "in this program", false], ["4 trimesters", "in its plan", false], ["3 courses", "to choose from lists", false]]);
  for (const value of Object.values(programs)) {
    for (const major of ["", ...Object.keys(value.majors?.items ?? {})]) for (const known of [true, false]) {
      const all = resultFigures(value, { states: {}, known, count: 3, major });
      assert.ok(all.length <= 4 && all.every(item => item.value && item.text && !/undefined|null|NaN/.test(item.value + item.text)));
    }
  }
});

test("the degree has a card for each trimester, then what the plan does not place", () => {
  assert.deepEqual(cards({}), [["Trimester 1", ["A 1", "A 2"]], ["Trimester 2", ["A 3", place]], ["Trimester 3", ["A 4", place]], ["Trimester 4", [place]], ["Project", ["P 1"]]]);
  assert.equal(degreeCards(program, {}, {}).at(-1).note, "After trimester 4");
});

test("electives fill the first places: done before running before planned, those of the major first", () => {
  const states = { ...done("N 1"), "D 1": { state: "running" } };
  assert.deepEqual(cards(states).slice(1, 4), [["Trimester 2", ["A 3", "N 1"]], ["Trimester 3", ["A 4", "D 1"]], ["Trimester 4", [place]]]);
  assert.deepEqual(cards(states, { planned: ["D 2"] })[3], ["Trimester 4", ["D 2"]]);
  assert.equal(cards(done("N 1", "D 2"), { major: "data" })[1][1][1], "D 2");
});

test("a course is done, running, planned, not passed or open, with its grade and every attempt", () => {
  const states = { "A 1": { state: "done", attempts: [{ term: "251", grade: "F", status: "" }, { term: "252", grade: "B+", status: "" }] }, "A 2": { state: "failed", attempts: [] },
    "A 3": { state: "running", attempts: [] }, "A 4": { state: "done", marked: true, attempts: [] } };
  const items = degreeCards(program, states, {}, { planned: ["A 1", "A 2", "P 1"] }).flatMap(card => card.items).filter(({ code }) => code);
  assert.deepEqual(items.map(({ code, state }) => [code, state]), [["A 1", "done"], ["A 2", "planned"], ["A 3", "running"], ["A 4", "done"], ["P 1", "planned"]]);
  assert.equal(items[0].grade, "B+");
  assert.match(items[0].detail, /F.*, .*B\+/);
  assert.deepEqual([items[3].grade, items[3].detail], ["ticked", "Marked as done by you"]);
  assert.equal(degreeCards(program, states, {})[0].items[1].state, "missed");
});

test("results outside the plan and results without a program are never hidden", () => {
  assert.deepEqual(cards({ ...done("A 1"), "X 9": { state: "failed" } }).at(-1), ["Other courses", ["X 9"]]);
  assert.deepEqual(cards(done("A 1"), {}, null), [["My courses in UCAM", ["A 1"]]]);
});

test("a program without a published plan has a card for each category", () => {
  assert.deepEqual(cards(done("A 1", "N 1"), {}, { ...program, plan: undefined }), [["Core", ["A 1", "A 2", "A 3", "A 4"]], ["Project", ["P 1"]], ["Electives", ["N 1", "2 courses from Electives"]]]);
});

test("every program shows every course once, from the first day to the last", () => {
  const catalog = file("courses.json");
  for (const [key, value] of Object.entries(programs)) {
    const all = [...new Set(value.categories.flatMap(({ courses = [], groups = [] }) => [...courses, ...groups.flatMap(group => group.courses)]))];
    for (const major of ["", ...Object.keys(value.majors?.items ?? {})]) {
      for (const states of [{}, done(all.filter((code, index) => index % 3 === 0)), done(all)]) {
        const shown = degreeCards(value, states, catalog, { major, planned: all.slice(0, 5) });
        const codes = shown.flatMap(({ items }) => items).map(({ code }) => code).filter(Boolean);
        assert.equal(new Set(codes).size, codes.length, `${key} ${major}: a course stands in two places`);
        assert.deepEqual(Object.keys(states).filter(code => !codes.includes(code)), [], `${key} ${major}`);
        for (const { title, items } of shown) assert.ok(title && items.every(({ code, text }) => code || text), `${key} ${title}`);
      }
    }
  }
});

test("Home draws the degree as a bar for each trimester, the done courses first", () => {
  const bars = degreeBars(program, { "A 2": { state: "done" }, "A 1": { state: "running" }, "A 3": { state: "failed" } }, {});
  assert.deepEqual(bars.map(({ parts }) => parts), [["done", "running"], ["open", "open"], ["open", "open"], ["open"]]);
  assert.equal(bars[0].text, "Trimester 1: 1 of 2 courses done, 1 running");
  assert.equal(bars.length, 4, "what the plan does not place has no bar");
  assert.deepEqual(degreeBars({ ...program, plan: undefined }, {}, {}), []);
  assert.deepEqual(degreeBars(null, {}, {}), []);
});

test("on a phone, the line of a trimester says how far it is", () => {
  const card = (...states) => ({ credits: "9 credits", items: states.map(state => ({ state })) });
  assert.deepEqual(cardProgress(card("done", "done"), true), { kind: "done", text: "complete" });
  assert.deepEqual(cardProgress(card("done", "running", "open"), true), { kind: "running", text: "1 of 3 done" });
  assert.deepEqual(cardProgress(card("done", "missed"), true), { kind: "missed", text: "1 of 2 done" });
  assert.deepEqual(cardProgress(card("planned", "open"), true), { kind: "open", text: "0 of 2 done" });
  assert.deepEqual(cardProgress(card("open"), false), { kind: "open", text: "9 credits" });
  assert.deepEqual(cardProgress({ credits: "", items: [{ state: "open" }] }, false), { kind: "open", text: "1 course" });
});

test("on a phone, Results opens the trimester with the running courses, else the one reached", () => {
  const cards = [["done"], ["running", "open"], ["running", "running"], ["open"]].map(states => ({ items: states.map(state => ({ state })) }));
  assert.equal(currentCard(cards, 1), 2);
  const idle = cards.map(() => ({ items: [{ state: "open" }] }));
  assert.equal(currentCard(idle, 3), 2);
  assert.equal(currentCard(idle, 9), 3);
  assert.equal(currentCard(idle), 0);
});
