import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cleanPrograms } from "../src/shared/curriculum.js";
import { cardFigure, cardProgress, cardShares, creditCard, currentCard, degreeCards, degreeTimeline, listFigures, resultFigures, resultHistory, resultSign, termTiles, tileColumns, countParts } from "../src/shared/progress-page.js";
import { cleanAcademicRecord, courseStates } from "../src/shared/record.js";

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

test("Results opens trimester 10 on reload even with more running courses in trimester 9", () => {
  const program = programs["BSCSE-current"];
  const record = cleanAcademicRecord({
    batch: "233", source: "ucam", attempts: [
      ...program.plan[8].filter(code => !code.startsWith("@")).map(code => ({ code, term: "262", status: "running" })),
      { code: program.plan[9].find(code => !code.startsWith("@")), term: "263", status: "running" }
    ]
  });
  const states = courseStates(record);
  const timeline = degreeTimeline(program, record, "241", "", "271");
  const shown = degreeCards(program, states, {}, { timeline });
  assert.equal(shown[currentCard(shown, 9)].term, 9, "the old default favors trimester 9");
  assert.equal(shown[currentCard(shown, 9, timeline.current)].term, 10);
  assert.equal(shown.filter(({ term }) => term).length, 12);
});

test("Results adds later trimesters for plans and attempts without moving the default to a future plan", () => {
  const program = programs["BSCSE-current"];
  const record = cleanAcademicRecord({
    batch: "233", attempts: [
      { code: "CSE 1111", term: "233", grade: "B" },
      { code: "CSE 1111", term: "273", status: "running" },
      { code: "CSE 1112", term: "233", grade: "A" }
    ]
  });
  const states = courseStates(record);
  const timeline = degreeTimeline(program, record, "", "281", "273");
  const shown = degreeCards(program, states, {}, { planned: ["CSE 1112"], timeline });
  assert.deepEqual(shown.filter(({ term }) => term).slice(-3).map(({ term }) => term), [12, 13, 14]);
  const selected = shown[currentCard(shown, 12, timeline.current)];
  assert.equal(selected.term, 13);
  assert.equal(selected.items.find(({ code }) => code === "CSE 1111").state, "running");
  assert.ok(selected.items.some(({ state }) => state === "open"), "later trimesters can surface unfinished requirements");
  const planned = shown.find(({ term }) => term === 14);
  assert.deepEqual(planned.items.map(({ code, state }) => [code, state]), [["CSE 1112", "planned"]]);
  assert.equal(states["CSE 1112"].state, "done", "planning a retake leaves completed credit intact");
});

test("an elapsed extra trimester surfaces outstanding courses without adding empty cards", () => {
  const program = { plan: [["CSE 1111"], ["CSE 1112"]], categories: [] };
  const record = cleanAcademicRecord({ batch: "233", attempts: [{ code: "CSE 1111", term: "233", grade: "B" }] });
  const timeline = degreeTimeline(program, record, "", "", "242");
  const shown = degreeCards(program, courseStates(record), {}, { timeline });
  assert.deepEqual(shown.at(-1).items.map(({ code, state }) => [code, state]), [["CSE 1112", "open"]]);
  assert.equal(shown.at(-1).term, 3);
  assert.deepEqual(degreeCards(program, done("CSE 1111", "CSE 1112"), {}, { timeline }).map(({ term }) => term), [1, 2]);
});

test("the credits card says what is counted and never that the degree is complete", () => {
  const record = cleanAcademicRecord({ degreeCredits: 141, attempts: [{ code: "A 1000", grade: "A" }] });
  const states = { "A 1": { state: "done", credits: 44 }, "A 2": { state: "running", credits: 13 } };
  const card = creditCard({ record, states, completed: 44, program });
  assert.equal(card.title, "44 of 141 credits completed");
  assert.deepEqual([card.more, card.text], ["13 credits running", ""], "only ticked courses need a word about where the credits come from");
  assert.equal(card.note, "");
  assert.deepEqual([Math.round(card.done * 100), card.percent], [31, "31%"]);
  assert.equal(Math.round(card.running * 100), 9);
  const over = creditCard({ record, states, completed: 150, program });
  assert.deepEqual([over.done, over.running, over.percent], [1, 0, "100%"]);
  assert.equal(creditCard({ record, states, completed: 140.5, program }).percent, "99%", "not complete yet");
  assert.match(creditCard({ record: { ...record, degreeCredits: 138 }, states, completed: 44, program }).note, /^UCAM lists 138 required credits\. The bundled curriculum lists 141/);
});

test("ticked courses are named as such, and without a total there is no bar", () => {
  const record = cleanAcademicRecord({ marked: ["A 1000"] });
  const card = creditCard({ record, states: { "A 1000": { state: "done", marked: true, credits: 1 } }, completed: 1 });
  assert.deepEqual(card, { title: "1 credit completed", percent: "", done: null, running: null, planned: null, more: "", text: "Counted from 1 course you marked.", note: "" });
});

test("the numbers of Results: what is open up to now and the lists, or what the program asks for", () => {
  const figures = (...args) => resultFigures(...args).map(({ value, text, warning = false }) => [value, text, warning]);
  const some = done("A 1", "A 2", "D 1");
  assert.deepEqual(figures(program, { states: some, known: true, count: 2, major: "data" }),
    [["1 course remaining", "in trimesters 1 to 2", true]], "how far each list is stands on its chip only");
  assert.deepEqual(figures(program, { states: done("A 1", "A 2"), known: true, count: 1 })[0], ["None remaining", "in trimester 1", false]);
  assert.deepEqual(figures(program, { states: some, known: true }), [], "an unknown trimester claims nothing");
  assert.deepEqual(figures(program, { states: {}, known: false }), [["141 credits", "in this program", false], ["4 trimesters", "in the curriculum", false], ["3 electives", "required", false]]);
  for (const value of Object.values(programs)) {
    for (const major of ["", ...Object.keys(value.majors?.items ?? {})]) for (const known of [true, false]) {
      const all = resultFigures(value, { states: {}, known, count: 3, major });
      assert.ok(all.length <= (known ? 1 : 3) && all.every(item => item.value && item.text && !/undefined|null|NaN/.test(item.value + item.text)));
    }
  }
});

test("the degree has a card for each trimester, then what the plan does not place", () => {
  assert.deepEqual(cards({}), [["Trimester 1", ["A 1", "A 2"]], ["Trimester 2", ["A 3", place]], ["Trimester 3", ["A 4", place]], ["Trimester 4", [place]], ["Project", ["P 1"]], ["Electives", ["3 courses from Electives"]]]);
  assert.equal(degreeCards(program, {}, {}).at(-2).note, "After trimester 4");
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
  assert.deepEqual([items[3].grade, items[3].label, items[3].detail], ["", "Marked by you", "Marked as completed by you"]);
  assert.equal(degreeCards(program, states, {})[0].items[1].state, "missed");
});

test("results outside the plan and results without a program are never hidden", () => {
  assert.deepEqual(cards({ ...done("A 1"), "X 9": { state: "failed" } }).at(-1), ["Other courses", ["X 9"]]);
  assert.deepEqual(cards(done("A 1"), {}, null), [["Courses from UCAM results", ["A 1"]]]);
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
        const codesOf = cards => cards.flatMap(({ items }) => items).map(({ code }) => code).filter(Boolean);
        for (const part of [shown.filter(({ list }) => !list), ...shown.filter(({ list }) => list).map(card => [card])]) {
          assert.equal(new Set(codesOf(part)).size, codesOf(part).length, `${key} ${major}: a course stands in two places`);
        }
        const codes = codesOf(shown);
        assert.deepEqual([...Object.keys(states), ...all.slice(0, 5)].filter(code => !codes.includes(code)), [], `${key} ${major}`);
        assert.ok(shown.every(({ title }) => title !== "Other courses"), `${key} ${major}: its own courses are part of the curriculum`);
        for (const { title, items } of shown) assert.ok(title && items.every(({ code, text }) => code || text), `${key} ${title}`);
      }
    }
  }
});

test("the line of a trimester says how far it is", () => {
  const card = (...states) => ({ credits: "9 credits", items: states.map(state => ({ state })) });
  assert.deepEqual(cardProgress(card("done", "done"), true), { kind: "done", text: "complete" });
  assert.deepEqual(cardProgress(card("done", "running", "open"), true), { kind: "running", text: "1 of 3 completed" });
  assert.deepEqual(cardProgress(card("done", "missed"), true), { kind: "missed", text: "1 of 2 completed" });
  assert.deepEqual(cardProgress(card("planned", "open"), true), { kind: "open", text: "0 of 2 completed" });
  assert.deepEqual(cardProgress(card("open"), false), { kind: "open", text: "9 credits" });
  assert.deepEqual(cardProgress({ credits: "", items: [{ state: "open" }] }, false), { kind: "open", text: "1 course" });
});

test("Results opens the trimester with the running courses, else the one reached", () => {
  const cards = [["done"], ["running", "open"], ["running", "running"], ["open"]].map(states => ({ items: states.map(state => ({ state })) }));
  assert.equal(currentCard(cards, 1), 2);
  const idle = cards.map(() => ({ items: [{ state: "open" }] }));
  assert.equal(currentCard(idle, 3), 2);
  assert.equal(currentCard(idle, 9), 3);
  assert.equal(currentCard(idle), 0);
});

test("a part of the degree bar has a share for what is done, running and not passed", () => {
  const items = ["done", "running", "missed", "planned", "open"].map(state => ({ state }));
  assert.deepEqual(cardShares({ items }), { done: 0.2, running: 0.2, missed: 0.2, planned: 0.2 });
  assert.deepEqual(degreeCards(program, {}, {}).map(card => card.term).slice(0, 2), [1, 2]);
  assert.equal(degreeCards(program, {}, {}).at(-1).term, undefined);
});

/** The card of a list: [[code, label] or the text of the open places], and its progress. */
const listOf = (key, title, states, options = {}) => {
  const card = degreeCards(programs[key], states, {}, options).find(item => item.title === title);
  return card && [card.items.map(({ code, label, text }) => code ? [code, label] : text), cardProgress(card, true).text];
};
const group = (key, category, major) => programs[key].categories.find(({ name }) => name === category).groups.filter(item => item.major === major).flatMap(({ courses }) => courses);
const titles = (key, states, options) => degreeCards(programs[key], states, {}, options).filter(({ term }) => !term).map(({ title }) => title);

test("a list to choose from has a card with what is completed, running and planned, and how many are still to choose", () => {
  const states = { "SOC 4101": { state: "running" }, "ECO 4101": { state: "done" } };
  assert.deepEqual(listOf("BSCSE-current", "General education, optional", states, { planned: ["ACT 2111"] }),
    [[["ECO 4101", "Completed"], ["SOC 4101", "Running"], ["ACT 2111", "Planned"]], "1 of 3 completed"]);
  assert.deepEqual(listOf("BSCSE-current", "General education, optional", {}, { planned: ["ACT 2111"] }), [[["ACT 2111", "Planned"], "2 courses from General education, optional"], "0 of 3 completed"]);
  assert.deepEqual(listOf("BSCSE-current", "General education, optional", { "ECO 4101": { state: "failed" } })[0], [["ECO 4101", "Failed"], "3 courses from General education, optional"]);
  assert.deepEqual(titles("BSCSE-current", {}), ["General education, optional", "Electives"]);
});

test("more planned courses than places are all in the card of the list", () => {
  const six = group("BSCSE-current", "Electives", "ai-data").slice(0, 6);
  const shown = degreeCards(programs["BSCSE-current"], {}, {}, { planned: six });
  assert.equal(shown.filter(({ term }) => term).flatMap(({ items }) => items).filter(({ state }) => state === "planned").length, 5);
  assert.deepEqual(listOf("BSCSE-current", "Electives", {}, { planned: six })[0].map(([code]) => code).sort(), [...six].sort());
  assert.equal(listOf("BSCSE-current", "Electives", done(six))[1], "complete");
});

test("a planned course and a course of the results that the curriculum does not have stand under Other courses", () => {
  const card = degreeCards(programs["BSCSE-current"], done("MKT 2320"), {}, { planned: ["FIN 3101", "CSE 1111"] }).at(-1);
  assert.deepEqual([card.title, card.note, card.items.map(({ code, label }) => [code, label])],
    ["Other courses", "Not part of this curriculum.", [["MKT 2320", "Completed"], ["FIN 3101", "Planned"]]]);
});

test("a list that is not required only shows with a course that no other list has", () => {
  const second = "Second major or minor in Economics";
  assert.equal(titles("BBA-231", {}).includes(second), false);
  assert.deepEqual(listOf("BBA-231", second, done("ECO 3370"), { planned: ["ECO 2314"] }), [[["ECO 3370", "Completed"], ["ECO 2314", "Planned"]], "1 completed"]);
  assert.equal(titles("AIS-231", done("FIN 4117")).includes("Second major in Finance and Fintech"), false, "it is an open elective too");
  assert.equal(titles("MSCSE", {}).includes("Bridging courses"), false);
});

test("M.Sc. in CSE: track courses have a card without a number, because UIU gives none", () => {
  const [one, two, three] = group("MSCSE", "Track courses", "software");
  assert.deepEqual(listOf("MSCSE", "Track courses", done(one), { planned: [two, three] }), [[[one, "Completed"], [two, "Planned"], [three, "Planned"]], "1 completed"]);
  assert.deepEqual(listOf("MSCSE", "Track courses", {})[0], ["Choose from Track courses"]);
});

test("English: the courses of a major stand in their list, or in their trimester once the major is saved", () => {
  const name = "Major, trimester 10";
  assert.deepEqual(listOf("ENG", name, {}), [["One group from " + name], "0 of 4 completed"]);
  assert.deepEqual(listOf("ENG", name, done("ENG 4201A"), { planned: ["ENG 4209"] }), [[["ENG 4201A", "Completed"], ["ENG 4209", "Planned"], "2 courses from " + name], "1 of 4 completed"]);
  assert.equal(listOf("ENG", name, done("ENG 4201A"), { major: "elt", planned: ["ENG 4209"] }), undefined);
  assert.deepEqual(listOf("ENG", name, done("ENG 4102"), { major: "elt" })[0], [["ENG 4102", "Completed"]], "a course of the other major");
});

test("a planned course and its lab fill one place, and the major keeps its places", () => {
  const name = "Elective II with lab";
  assert.equal(listOf("EEE-231", name, {}, { planned: ["EEE 4121", "EEE 4122"] })[0].at(-1), "One course from " + name);
  assert.equal(listOf("EEE-231", name, done("EEE 4121"), { planned: ["EEE 4122"] })[0].at(-1), "One course from " + name);
  assert.equal(listOf("EEE-231", name, {}, { planned: ["EEE 4121"] })[0].at(-1), "2 courses from " + name);
  assert.deepEqual(cards({}, { major: "data", planned: ["N 1", "D 2"] }).slice(1, 4).flatMap(([, items]) => items), ["A 3", "D 2", "A 4", "N 1", place]);
});

test("a list never opens first when there are trimesters", () => {
  const electives = group("BSCSE-current", "Electives", "software").slice(0, 4);
  const shown = degreeCards(programs["BSCSE-current"], Object.fromEntries(electives.map(code => [code, { state: "running" }])), {});
  assert.ok(shown[currentCard(shown, 11)].term);
  assert.equal(shown[currentCard(degreeCards(programs["BSCSE-current"], {}, {}), 99)].term, 12);
});

test("the line of a list says what it asks for, as far as UIU says it", () => {
  const items = [{ state: "planned" }];
  assert.equal(cardProgress({ credits: "", items, list: { done: 0, needed: 3 } }, false).text, "3 courses");
  assert.equal(cardProgress({ credits: "", items, list: { done: 0, needed: null } }, false).text, "");
  assert.deepEqual(cardProgress({ credits: "", items, list: { done: 2, needed: null } }, true), { kind: "running", text: "2 completed" });
});

test("planned credits stand beside the running ones and never count as completed", () => {
  const record = cleanAcademicRecord({ attempts: [{ code: "A 1000", grade: "A" }] });
  const states = { "A 1": { state: "done", credits: 3 }, "A 2": { state: "running", credits: 3 } };
  const card = (planned, own = states) => creditCard({ record, states: own, completed: 3, program, planned, creditsOf: () => 3 });
  assert.equal(card(["A 3", "D 1"]).more, "3 credits running · 6 planned");
  assert.equal(card(["A 3"], done("A 1")).more, "3 credits planned");
  assert.equal(card(["A 2"]).more, "3 credits running", "a course that runs already is not planned too");
  assert.deepEqual([card(["A 3"]).title, card(["A 3"]).percent, card(["A 3"]).done], [card([]).title, card([]).percent, card([]).done]);
});

test("the lists count the same on Electives and in the chips of Results", () => {
  const states = { "CSE 4811": { state: "done" }, "CSE 4815": { state: "running" }, "ECO 4101": { state: "done" } };
  const figures = listFigures(programs["BSCSE-current"], states);
  assert.deepEqual(figures, [{ value: "1 of 3", unit: "completed", text: "General education, optional" }, { value: "1 of 5", unit: "completed", text: "Electives", running: 1 }]);
  assert.deepEqual(["General education, optional", "Electives"].map(title => listOf("BSCSE-current", title, states)[1]), figures.map(({ value }) => value + " completed"));
  const cse = programs["BSCSE-current"];
  const withMajor = listFigures(cse, states, "ai-data").find(({ details }) => details);
  assert.deepEqual(withMajor, { value: "1 of 5", unit: "completed", text: "Electives", running: 1,
    details: ["Major: 1 of 4 done"] });
  const majorCard = degreeCards(cse, states, {}, { major: "ai-data" }).find(({ title }) => title === "Electives");
  assert.equal(cardProgress(majorCard, true).text, withMajor.value + " completed");
  assert.deepEqual(majorCard.majorDetails, ["Includes at least 4 from AI and Data Science."]);
  const draft = ["CSE 4883", "CSE 4883", "CSE 4811", "CSE 4815", "SOC 4101", "ECO 4101"];
  const plannedFigures = listFigures(cse, states, "ai-data", draft);
  assert.deepEqual(plannedFigures, [
    { value: "1 of 3", unit: "completed", text: "General education, optional", planned: 1 },
    { value: "1 of 5", unit: "completed", text: "Electives", running: 1, planned: 1,
      details: ["Major: 1 of 4 done · 1 planned"] }
  ]);
  const twoPlanned = ["CSE 4883", "CSE 4891"];
  const forMajor = major => listFigures(cse, {}, major, twoPlanned).find(({ details }) => details);
  assert.deepEqual(forMajor("embedded-robotics"), { value: "0 of 5", unit: "completed", text: "Electives", planned: 2,
    details: ["Major: 0 of 4 done · 2 elsewhere"] });
  assert.deepEqual(forMajor("business-systems").details,
    ["Major: 0 of 4 done · 1 here, 1 elsewhere"]);
  assert.deepEqual(forMajor("ai-data").details, ["Major: 0 of 4 done · 2 planned"]);
  const plannerCards = degreeCards(cse, states, {}, { major: "ai-data", planned: draft });
  for (const figure of plannedFigures) {
    const card = plannerCards.find(({ title }) => figure.text.startsWith(title));
    assert.equal(card.items.filter(({ state }) => state === "planned").length, figure.planned);
    assert.equal(cardProgress(card, true).text, figure.value + " completed");
  }
  const running = title => degreeCards(programs["BSCSE-current"], states, {}).find(card => card.title === title).list.running;
  assert.deepEqual([running("General education, optional"), running("Electives")], [0, 1]);
  assert.deepEqual(listFigures(programs.MSCSE, { "CSE 6147": { state: "running" } }), [{ value: "0", unit: "completed", text: "Track courses", running: 1 }]);
});

test("a list of one course that has its place in a trimester only shows with a course", () => {
  const majors = ["Major, trimester 10", "Major, trimester 11", "Major, trimester 12"];
  assert.deepEqual(titles("ENG", {}), majors);
  const [first] = programs.ENG.categories.find(({ name }) => name === "Elective, term 5").courses;
  for (const [states, planned] of [[done(first), []], [{ [first]: { state: "failed" } }, []], [{}, [first]]]) assert.deepEqual(titles("ENG", states, { planned }), ["Elective, term 5", ...majors]);
  assert.ok(titles("EDS", {}).includes("Research, practicum or internship"), "no trimester has a place for it");
});

test("a button of a list says the count and what it counts", () => {
  const list = (done, needed, credits = "") => ({ credits, items: [], list: { done, needed } });
  assert.deepEqual(cardFigure(list(1, 5), true), { value: "1 of 5", unit: "completed" });
  assert.deepEqual(cardFigure(list(4, 3), true), { value: "3 of 3", unit: "completed" }, "never more than the list asks");
  assert.deepEqual(cardFigure(list(2, null), true), { value: "2", unit: "completed" });
  assert.deepEqual(cardFigure(list(0, 3), false), { value: "3", unit: "courses" });
  assert.deepEqual(cardFigure(list(0, 3, "9 credits"), false), { value: "9", unit: "credits" });
  assert.deepEqual(cardFigure(list(0, null), false), { value: "", unit: "" });
});

test("the bar of a list has a part for each course, and a count without an end has none", () => {
  const kinds = (...args) => countParts(...args)?.map(({ kind, size }) => kind + size).join(" ") ?? null;
  assert.equal(kinds("2 of 5", { running: 1, planned: 1 }), "done1 done1 running1 planned1 open1");
  assert.equal(kinds("0 of 3"), "open1 open1 open1");
  assert.equal(kinds("3 of 3", { planned: 2 }), "done1 done1 done1", "never more than the list asks");
  assert.equal(kinds("4 of 20", { running: 2 }), "done4 running2 open14", "a long list has one part for each kind");
  assert.deepEqual([kinds("4"), kinds("9 credits"), kinds("")], [null, null, null]);
});

test("the bar of the credits never runs over its end", () => {
  const record = cleanAcademicRecord({ degreeCredits: 10 });
  const states = { "A 1": { state: "done", credits: 6 }, "A 2": { state: "running", credits: 3 } };
  const { done, running, planned } = creditCard({ record, states, completed: 6, planned: ["A 3", "A 4"], creditsOf: () => 3 });
  assert.deepEqual([done, running, planned].map(part => Math.round(part * 10)), [6, 3, 1]);
  assert.equal(creditCard({ record, states, completed: 12 }).planned, 0);
});

test("Results by trimester has every recorded attempt, opens only the newest trimester and ends with marked courses", () => {
  const catalog = { "CSE 1111": { name: "Programming", credits: 3 }, "CSE 2213": { name: "Discrete", credits: 3 } };
  const record = cleanAcademicRecord({ marked: ["CSE 2213"], markedGrades: { "CSE 2213": "B" }, attempts: [
    { term: "251", code: "CSI 121", title: "Old name", credits: 3, grade: "F", point: 0 }, { term: "252", code: "CSE 1111", credits: 3, grade: "A", point: 4 },
    { term: "253", code: "CSE 9999", credits: 3, status: "running" }] });
  const groups = resultHistory({ record, states: courseStates(record, catalog, { "CSI 121": "CSE 1111" }), catalog, totals: new Map([["251", [{ label: "Trimester GPA", value: "1.00" }]], ["252", [{ label: "Trimester GPA", value: "4.00" }]]]) });
  assert.deepEqual(groups.map(({ title, closed, rows }) => [title, closed, rows[0].open, rows[0].grade]), [
    ["253 · Fall 2025", false, "CSE 9999", ""], ["252 · Summer 2025", true, "CSE 1111", "A"], ["251 · Spring 2025", true, "CSE 1111", "F"], ["Marked completed", true, "CSE 2213", "B"]]);
  assert.equal(groups.at(-1).rows[0].point, 3);
});

test("the recorded trimesters to choose from run from the first to the last, each with its GPA", () => {
  const record = cleanAcademicRecord({ marked: ["CSE 2213"], attempts: [
    { term: "251", code: "CSE 1111", credits: 3, grade: "A", point: 4 }, { term: "252", code: "CSE 1112", credits: 1, grade: "W", status: "withdrawn" },
    { term: "253", code: "CSE 9998", credits: 3, status: "running" }, { term: "253", code: "CSE 9997", credits: 3, grade: "W", status: "withdrawn" }] });
  const gpa = (label, value) => ({ label, value });
  const history = totals => resultHistory({ record, states: courseStates(record, {}), catalog: {}, totals: new Map(totals) });
  const groups = history([["251", [gpa("Trimester GPA", "4.00"), gpa("CGPA", "3.90")]]]);
  assert.deepEqual(termTiles(groups).map(({ label, note }) => [label, note]), [["Spring 2025", "GPA 4.00"], ["Summer 2025", "No GPA"], ["Fall 2025", "Running"]]);
  assert.equal(termTiles(groups)[0].about, "251 · Spring 2025, 1 course, Trimester GPA 4.00, CGPA 3.90");
  assert.equal(termTiles(history([["251", [gpa("Estimated trimester GPA", "4.00")]]]))[0].note, "Est. 4.00");
  assert.deepEqual(groups.slice(0, 3).map(({ status, running }) => [status, running]), [["Running", true], ["No GPA", false], ["GPA 4.00", false]]);
  assert.deepEqual(termTiles(groups).map(({ running }) => running), [false, false, true]);
  assert.equal(history([["251", [gpa("Estimated trimester GPA", "4.00")]]])[2].status, "Est. GPA 4.00");
  assert.deepEqual(["Completed", "Waived", "Running", "Failed", "Withdrawn"].map(resultSign), ["done", "done", "running", "missed", "missed"]);
});

test("the tiles of Results are alike, in at most three rows while seven fit beside each other", () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 10, 13, 16, 19, 21].map(tileColumns), [1, 2, 3, 2, 3, 4, 5, 7, 6, 7, 7]);
  assert.equal(tileColumns(25), 7);
});
