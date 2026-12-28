import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { catalogText, checkStatus, exportCourses, listTitle, myChanges, programGroups, programNotes, programViews, subjectGroups, timeAgo, trashCourses, updateCounts } from "../src/shared/catalog-page.js";
import { programCourses } from "../src/shared/curriculum.js";

const read = path => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const course = (name, credits = 3) => ({ name, credits });
const catalog = { "A 1": course("One"), "A 2": course("Two", 1), "A 3": course("Networks"), "A 4": course("Data"), "A 5": course("Five"), "B 10": course("Ten"), "B 9": course("Nine") };
const program = {
  curriculum: "Fall 2025 onward", credits: 100, source: "x",
  majors: { word: "Major", items: { net: "Networks", data: "Data" } },
  categories: [
    { name: "Core", courses: ["A 1", "A 2", "A 5"] },
    { name: "Electives", credits: 6, choose: 2, note: "Ask your advisor", groups: [{ major: "net", name: "", courses: ["A 3"] }, { major: "data", name: "", courses: ["A 3", "A 4"] }] },
    { name: "Track", groups: [{ name: "First", courses: ["B 9", "B 10"] }] }],
  plan: [["A 1", "@Electives", "@Electives"], ["A 2", "@Track"]]
};
const offering = { term: "271", complete: true, source: "y", courses: ["A 1", "A 4"] };

test("every course is in a group by the letters of its code, in the order of its number", () => {
  assert.deepEqual(subjectGroups(["B 10", "A 2", "B 9"]).map(({ subject, codes }) => [subject, codes]), [["A", ["A 2"]], ["B", ["B 9", "B 10"]]]);
});

test("the title of the list says how many courses it has and which", () => {
  assert.equal(listTitle(1366), "1,366 courses");
  assert.equal(listTitle(1, { subject: "STAT" }), "1 STAT course");
  assert.equal(listTitle(78, { program: "B.Sc. in CSE" }), "78 courses in B.Sc. in CSE");
});

test("the top says how many courses and subjects there are, and how many are the student's", () => {
  assert.equal(catalogText(["A 1", "A 2", "B 9"]), "3 courses in 2 subjects.");
  assert.equal(catalogText(["A 1"], 1), "1 course in 1 subject. 1 is added or changed by you.");
});

test("the program of the student is one press away, with what is offered of it", () => {
  assert.deepEqual(programViews("p", "My program", program, catalog, { offering }), [
    { title: "My program", text: "7 courses, by trimester", filter: { program: "p", offeredOnly: false } },
    { title: "Offered in Spring 2027", text: "2 courses of your program", filter: { program: "p", offeredOnly: true } }]);
  assert.deepEqual(programViews("p", "My program", { ...program, plan: undefined }, catalog).map(({ text }) => text), ["7 courses, by category"]);
});

test("a program shows its trimesters, then what the plan does not place", () => {
  const groups = programGroups(program, catalog);
  assert.deepEqual(groups.map(({ title, count }) => [title, count]),
    [["Trimester 1", "3 courses"], ["Trimester 2", "1 course"], ["Core, not in the plan", "1 course"], ["Electives", "2 courses"], ["Track", "2 courses"]]);
  const [one, , , electives] = groups;
  assert.equal(one.note, "9 credits.");
  assert.deepEqual(one.picks.map(({ category, text }) => [category, text]), [["Electives", "2 courses from Electives"]]);
  assert.ok(groups.some(({ key }) => key === one.picks[0].category), "the row leads to a group");
  assert.equal(electives.note, "6 credits, choose 2. Ask your advisor.");
  assert.deepEqual(electives.parts.map(({ title, codes }) => [title, codes]), [["Networks", ["A 3"]], ["Data", ["A 3", "A 4"]]]);
});

test("a major shows only its own courses, without its name above each part", () => {
  const electives = programGroups(program, catalog, { major: "data" }).find(({ key }) => key === "Electives");
  assert.deepEqual(electives.parts.map(({ title, codes }) => [title, codes]), [["", ["A 3", "A 4"]]]);
});

test("only offered courses leaves out empty groups and places to fill", () => {
  const groups = programGroups(program, catalog, { offering, offeredOnly: true });
  assert.deepEqual(groups.map(({ title, count, picks }) => [title, count, picks.length]), [["Trimester 1", "1 course", 0], ["Electives", "1 course", 0]]);
});

test("the groups of every real program have all its courses and one name each", () => {
  const courses = read("courses.json");
  for (const [key, value] of Object.entries(read("data/programs.json"))) {
    for (const major of ["", ...Object.keys(value.majors?.items ?? {})]) {
      const groups = programGroups(value, courses, { major });
      assert.equal(new Set(groups.map(group => group.key)).size, groups.length, `${key} ${major}: a name is used twice`);
      const shown = new Set(groups.flatMap(({ parts }) => parts.flatMap(({ codes }) => codes)));
      assert.deepEqual([...programCourses(value, major)].filter(code => !shown.has(code)), [], `${key} ${major}`);
      const keys = new Set(groups.map(group => group.key));
      for (const { picks } of groups) for (const { category } of picks) assert.ok(keys.has(category), `${key} ${major}: no group ${category}`);
    }
  }
});

test("the notes say how complete the list of offered courses is", () => {
  const notes = (...values) => programNotes({ ...program, ...values[1] }, values[0], "271");
  assert.deepEqual(notes(offering), ["Curriculum: Fall 2025 onward, 100 credits."]);
  assert.equal(notes({ ...offering, complete: false })[1], "Only a part of the Spring 2027 list is published.");
  assert.equal(notes({ ...offering, term: "263" })[1], "The newest list of offered courses is from Fall 2026.");
  assert.equal(notes(undefined)[1], "No list of offered courses was found for this program.");
  assert.match(notes(offering, { plan: undefined })[1], /no trimester plan/);
});

const layers = { shared: { "A 1": course("One"), "A 2": course("Two"), "A 3": course("Three") }, user: { "A 1": course("Mine"), "A 3": course("Hidden"), "Z 1": course("Own") }, trash: ["A 3"], deleted: ["A 2"] };

test("my changes are courses I added, edited or moved to Trash", () => {
  assert.deepEqual(myChanges(layers), { added: ["Z 1"], edited: ["A 1"], trash: ["A 3"] });
});

test("the last check is told in words", () => {
  const now = Date.parse("2026-12-24T10:00:00Z");
  const ago = minutes => timeAgo(now - minutes * 60_000, now);
  assert.deepEqual([0, 1, 59, 60, 23 * 60, 24 * 60, 65 * 24 * 60].map(ago), ["just now", "1 minute ago", "59 minutes ago", "1 hour ago", "23 hours ago", "1 day ago", "2 months ago"]);
  const checkedAt = now - 2 * 3600_000;
  assert.deepEqual(checkStatus({ checkedAt, error: "" }, false, now), { title: "Up to date", detail: "Checked 2 hours ago." });
  assert.deepEqual(checkStatus({ checkedAt, error: "No connection." }, false, now), { title: "The last check failed", detail: "The last good check was 2 hours ago." });
  assert.deepEqual(checkStatus({ checkedAt: 0, error: "" }, false, now), { title: "Not checked yet", detail: "" });
  assert.equal(checkStatus({ checkedAt, error: "No connection." }, true, now).title, "Checking…");
  assert.equal(updateCounts({ added: 3, updated: 0, removed: 1 }), "3 new, 1 removed");
});

test("an export has all courses, mine, or one group, and a search makes it smaller", () => {
  const data = { catalog: { ...catalog, "Z 1": course("Own") }, layers, programs: { "BSCSE-current": program }, offerings: { "BSCSE-current": offering }, aliases: {} };
  const of = choice => { const { file, courses } = exportCourses({ group: "all", ...choice }, data, "2026-12-24"); return [file, Object.keys(courses)]; };
  assert.deepEqual(of({}), ["uiu-courses-2026-12-24.json", ["A 1", "A 2", "A 3", "A 4", "A 5", "B 9", "B 10", "Z 1"]]);
  assert.deepEqual(of({ group: "mine" }), ["uiu-courses-mine-2026-12-24.json", ["A 1", "Z 1"]]);
  assert.deepEqual([of({ group: "added" })[1], of({ group: "edited" })[1]], [["Z 1"], ["A 1"]]);
  assert.deepEqual(of({ group: "BSCSE-current", major: "net" }), ["uiu-courses-bscse-current-net-2026-12-24.json", ["A 1", "A 2", "A 3", "A 5", "B 9", "B 10"]]);
  assert.deepEqual(of({ query: "B " }), ["uiu-courses-b-2026-12-24.json", ["B 9", "B 10"]]);
  assert.deepEqual(of({ query: "nothing" })[1], []);
  assert.deepEqual(of({ group: "BSCSE-current", offeredOnly: true }), ["uiu-courses-bscse-current-offered-spring-2027-2026-12-24.json", ["A 1", "A 4"]]);
  assert.deepEqual(of({ group: "BSCSE-current", major: "net", offeredOnly: true })[1], ["A 1"]);
  assert.equal(of({ offeredOnly: true })[0], "uiu-courses-2026-12-24.json", "only a program has a list of offered courses");
});

test("a search in Trash looks at the code and the name, with the student's own edits", () => {
  const own = { shared: catalog, user: { "A 2": { name: "Renamed" }, "Z 1": course("Own") }, trash: ["Z 1", "B 10", "A 2"], deleted: ["A 3"] };
  const of = query => trashCourses(own, query).map(({ code, name }) => `${code} ${name}`);
  assert.deepEqual(of(""), ["A 2 Renamed", "B 10 Ten", "Z 1 Own"]);
  assert.deepEqual([of("ren"), of("b1"), of("Two"), of("A 3")], [["A 2 Renamed"], ["B 10 Ten"], [], []]);
});
