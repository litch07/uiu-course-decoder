import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildAll } from "../scripts/catalog-files.js";
import { cleanPrograms, coursePlace, majorOf, majorPlan, programCourses, programSections, shownGroups } from "../src/shared/curriculum.js";
import { electiveLists, electiveProgress, likelyMajor, missingCourses, reachedTrimesters, suggestedCourses } from "../src/shared/eligibility.js";
import { calendarAudience, changeProfile, cleanProfile, dismissedMajors, dismissMajor, programFields, PROGRAM_GROUPS, PROGRAM_LABELS, programLine } from "../src/shared/programs.js";

const file = name => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));
const programs = cleanPrograms(file("data/programs.json"));
const done = (...codes) => Object.fromEntries(codes.flat().map(code => [code, { state: "done" }]));
const group = (key, category, major, name) => programs[key].categories.find(item => item.name === category).groups
  .find(item => item.major === major && item.name === name).courses;
const programCoursesOf = key => [...programCourses(programs[key])];
/** The lines of the categories that have majors. */
const progress = (key, states, major) => {
  const other = programs[key].categories.filter(item => !item.groups?.some(({ major: id }) => id)).map(({ name }) => name);
  return electiveProgress(programs[key], states, major).filter(({ label }) => !other.includes(label)).map(({ part, ...line }) => line);
};
/** Everything the plan names, so that only electives can be missing. */
const planned = key => programs[key].plan.flat().filter(item => item[0] !== "@");
const missing = (key, major, ...codes) => missingCourses(programs[key], done(planned(key), ...codes), 12, major);
const picksOf = (result, name) => result.picks.find(({ category }) => category === name)?.count ?? 0;

const program = {
  majors: { word: "Track", items: { net: "Networks", data: "Data" } },
  categories: [{ name: "Core", courses: ["A 1", "A 2"] },
    { name: "Electives", credits: 6, choose: 2, majorNeeds: 1, groups: [
      { major: "net", courses: ["N 1", "B 1"] }, { major: "data", courses: ["D 1", "B 1"] }, { name: "Any track", courses: ["X 1"] }] }],
  plan: [["A 1", "@Electives"], ["A 2", "@Electives"]]
};
const courses = Object.fromEntries(["A 1", "A 2", "N 1", "B 1", "D 1", "X 1"].map(code => [code, { credits: 3 }]));

test("a major shows its own courses and those for everyone", () => {
  assert.deepEqual([...programCourses(program, "net")], ["A 1", "A 2", "N 1", "B 1", "X 1"]);
  assert.deepEqual([...programCourses(program)], ["A 1", "A 2", "N 1", "B 1", "D 1", "X 1"]);
  assert.deepEqual(shownGroups(program.categories[1], "data").map(item => item.major ?? item.name), ["data", "Any track"]);
  const electives = major => programSections(program, courses, major).at(-1);
  assert.deepEqual([electives("net").title, electives("net").category, electives("").title], ["Electives: Networks", "Electives", "Electives"]);
  assert.equal(electives("net").groups.length, 2);
});

test("the place of a course names its majors", () => {
  assert.equal(coursePlace(program, "N 1"), "Electives, Networks");
  assert.equal(coursePlace(program, "B 1"), "Electives, Networks and Data");
  assert.equal(coursePlace(programs["BSCSE-current"], "CSE 3542"), "Electives, 5 majors");
  assert.equal(coursePlace(programs["BBA-231"], "MKT 4203").startsWith("Major, Marketing, compulsory"), true);
});

test("an unknown major and another program's major are not used", () => {
  assert.equal(majorOf(program, "net"), "net");
  for (const value of ["art", "", undefined, "constructor"]) assert.equal(majorOf(program, value), "");
  assert.equal(majorOf({ categories: [] }, "net"), "");
  assert.equal(majorOf(undefined, "net"), "");
  assert.deepEqual(cleanProfile({ program: "ENG", major: "elt" }), { program: "ENG", batch: "", major: "elt" });
  assert.equal(cleanProfile({ program: "", major: "elt" }).major, "");
  for (const major of ["<b>", undefined, 5]) assert.equal(cleanProfile({ program: "ENG", major }).major, "");
});

test("another program clears the major, the same program keeps it", () => {
  const profile = { program: "ENG", batch: "243", major: "elt" };
  assert.deepEqual(changeProfile(profile, { program: "MBA-211" }), { program: "MBA-211", batch: "243", major: "" });
  assert.deepEqual(changeProfile(profile, { program: "ENG", batch: "251" }), { program: "ENG", batch: "251", major: "elt" });
  assert.equal(changeProfile(profile, { major: "literature" }).major, "literature");
  assert.equal(changeProfile(undefined, { program: "ENG", major: "elt" }).major, "elt", "from a backup or a first choice");
});

test("programs with a broken major are left out", () => {
  const clean = change => { const copy = structuredClone(program); change(copy); return Object.keys(cleanPrograms({ MSCSE: copy })).length; };
  assert.equal(clean(() => {}), 1);
  assert.equal(clean(copy => { copy.categories[1].groups[0].major = "art"; }), 0);
  assert.equal(clean(copy => { copy.majors.items.net = 5; }), 0);
  assert.equal(clean(copy => { delete copy.majors; }), 0);
});

test("elective lists: one for the chosen major, or one for each", () => {
  assert.deepEqual(electiveLists(program, "net"), [{ category: "Electives", title: "Electives", own: true, courses: ["N 1", "B 1"] },
    { category: "Electives", title: "Any track", own: false, courses: ["X 1"] }]);
  assert.deepEqual(electiveLists(program).map(({ title, own }) => [title, own]), [["Networks", false], ["Data", false], ["Any track", false]]);
  assert.deepEqual(electiveLists(programs["EEE-231"], "power").map(({ title }) => title), ["Elective I", "Elective II with lab", "Added by the 2027 elective notice", "General education, optional", "Internship or industrial training"]);
  assert.deepEqual(electiveLists(programs["BBA-231"], "finance").map(({ title }) => title), ["Major, compulsory", "Major, electives", "GED electives",
    "Second major or minor in Economics: Second major", "Second major or minor in Economics: Minor"]);
  assert.equal(electiveLists(programs["BBA-231"]).filter(({ category }) => category === "Major").length, 10);
});

test("a program without majors has its lists to choose from too", () => {
  assert.deepEqual(electiveLists(programs["BSDS-233"]).map(({ category, title, own }) => [category === title, own]), Array(4).fill([true, false]));
  assert.equal(electiveLists(programs["CE-251"]).filter(({ category }) => category === "Electives")[0].title, "Electives: Structural Engineering");
  const optional = programs["BSDS-233"].categories.find(({ name }) => name === "Humanities, optional").courses;
  assert.deepEqual(electiveProgress(programs["BSDS-233"], done(optional.slice(0, 5)))[0], { label: "Humanities, optional", taken: 3, needed: 3, part: false });
});

test("CSE: four of five electives from the major", () => {
  const software = group("BSCSE-current", "Electives", "software").filter(code => code !== "CSE 3542");
  const network = group("BSCSE-current", "Electives", "network-security").filter(code => !software.includes(code));
  const states = done(software.slice(0, 1), network.slice(0, 3));
  assert.deepEqual(progress("BSCSE-current", states, "software"),
    [{ label: "Electives", taken: 2, needed: 5 }, { label: "Software Engineering", taken: 1, needed: 4 }], "only one place is free for another area");
  assert.deepEqual(progress("BSCSE-current", states), [{ label: "Electives", taken: 4, needed: 5 }]);
  assert.deepEqual(electiveProgress(programs["BSCSE-current"], states, "software").map(({ part }) => part), [false, false, true]);
  assert.equal(picksOf(missing("BSCSE-current", "software", software.slice(0, 1), network.slice(0, 3)), "Electives"), 3);
  assert.equal(picksOf(missing("BSCSE-current", "", software.slice(0, 1), network.slice(0, 3)), "Electives"), 1);
  assert.equal(picksOf(missing("BSCSE-current", "software", software.slice(0, 5)), "Electives"), 0, "all five from the major");
});

test("EEE: a course and its lab count as one", () => {
  const name = "Elective II with lab";
  assert.equal(picksOf(missing("EEE-231", ""), name), 2);
  assert.equal(picksOf(missing("EEE-231", "", "EEE 4121", "EEE 4122"), name), 1);
  assert.equal(picksOf(missing("EEE-231", "", "EEE 4121"), name), 2, "the lab is not done yet");
  assert.equal(picksOf(missing("EEE-231", "power", "EEE 4121", "EEE 4122", "EEE 4311", "EEE 4312"), name), 1, "one pair must be from the major");
  assert.equal(picksOf(missing("EEE-231", "power", "EEE 4215", "EEE 4216", "EEE 4311", "EEE 4312"), name), 0);
  assert.equal(picksOf(missing("EEE-231", "power", "EEE 4225", "EEE 4226"), name), 1, "a pair in two groups counts once");
});

test("BBA: five compulsory courses, named once all places are due, and two electives", () => {
  const compulsory = group("BBA-231", "Major", "marketing", "Compulsory");
  const electives = group("BBA-231", "Major", "marketing", "Electives");
  const other = group("BBA-231", "Major", "finance", "Compulsory");
  const result = missing("BBA-231", "marketing", compulsory.slice(0, 3), electives[0], other);
  assert.deepEqual(result.courses, compulsory.slice(3));
  assert.equal(picksOf(result, "Major"), 1);
  assert.equal(picksOf(missing("BBA-231", "", other), "Major"), 2);
  const early = missingCourses(programs["BBA-231"], done(planned("BBA-231")), 10, "marketing");
  assert.deepEqual([early.courses, picksOf(early, "Major")], [[], 2], "the plan does not say which two come first");
  assert.deepEqual(progress("BBA-231", done(compulsory, other), "marketing").map(({ taken, needed }) => [taken, needed]), [[5, 7], [5, 5], [0, 2]]);
});

test("English: the plan holds the courses of the major", () => {
  const plan = majorPlan(programs.ENG, "elt");
  assert.deepEqual(plan[9], ["ENG 4201A", "ENG 4209", "ENG 4211", "ENG 4210"]);
  assert.deepEqual(majorPlan(programs.ENG)[9], ["@Major, trimester 10"]);
  assert.deepEqual(missing("ENG", "elt", plan[9], plan[10]).courses, plan[11]);
  assert.deepEqual(missing("ENG", "").courses, []);
  const titles = programSections(programs.ENG, file("courses.json"), "elt").map(({ title }) => title);
  assert.equal(titles.some(title => title.startsWith("Major")), false, "its courses stand in their trimesters");
  assert.equal(reachedTrimesters(programs.ENG, done(plan.flat()), "", "271", "elt"), 12);
  assert.ok(suggestedCourses(programs.ENG, done(planned("ENG")), { major: "elt", statusOf: () => ({ kind: "open" }) }).includes("ENG 4209"));
  assert.deepEqual(progress("ENG", done(plan[9]), "elt").map(({ taken, needed }) => [taken, needed]), [[4, 4], [0, 4], [0, 3]]);
});

test("Economics, MBA, Executive MBA and M.Sc. in CSE", () => {
  const financial = group("BSECO-231", "Open electives", "financial");
  assert.deepEqual(progress("BSECO-231", done(financial.slice(0, 6)), "financial"),
    [{ label: "Open electives", taken: 6, needed: 9 }, { label: "Financial Economics", taken: 5, needed: 5 }]);
  const own = key => group(key, "Concentration", "marketing").filter(code => !group(key, "Concentration", "business-analytics").includes(code));
  for (const [key, needed] of [["MBA-211", 4], ["EMBA-211", 3]]) {
    const count = (major, codes) => progress(key, done(codes), major);
    assert.deepEqual(count("marketing", own(key).slice(0, 2)), [{ label: "Concentration", taken: 2, needed }]);
    assert.equal(count("business-analytics", own(key).slice(0, 2))[0].taken, 0, "courses of another concentration do not count");
  }
  assert.deepEqual(progress("MSCSE", done(group("MSCSE", "Track courses", "software").slice(0, 3)), "software"),
    [{ label: "Track courses", taken: 3, needed: null }]);
});

test("eight programs have majors, and every program stands under one department", () => {
  assert.deepEqual(Object.keys(programs).filter(key => programs[key].majors).sort(),
    ["BBA-231", "BSCSE-current", "BSECO-231", "EEE-231", "EMBA-211", "ENG", "MBA-211", "MSCSE"]);
  assert.equal(PROGRAM_GROUPS.flatMap(([, list]) => list).length, 19);
  const cards = programFields({ BGE: {}, "MBA-211": { credits: 60 } }).flatMap(({ programs }) => programs);
  assert.deepEqual(cards.map(({ key }) => key).sort(), Object.keys(PROGRAM_LABELS).sort(), "every program is on one card");
  assert.deepEqual([cards.find(({ key }) => key === "MBA-211").credits, cards.find(({ key }) => key === "BGE").credits], [60, null]);
  assert.equal(Object.keys(PROGRAM_LABELS).length, 19);
  assert.deepEqual(["MSCSE", "MDS", "BSCSE-current", "BPHARM"].map(calendarAudience), ["grad", "grad", "ug", ""]);
});

const cse = programs["BSCSE-current"];
/** Courses that only one major of CSE has. */
const only = (major, count) => group("BSCSE-current", "Electives", major)
  .filter(code => cse.categories.find(({ name }) => name === "Electives").groups.filter(({ courses: list }) => list.includes(code)).length === 1).slice(0, count);

test("a major is suggested with three courses and two more than any other", () => {
  const [ai, software] = [only("ai-data", 4), only("software", 2)];
  assert.equal(likelyMajor(cse, done(ai.slice(0, 2))), "", "two courses say too little");
  assert.equal(likelyMajor(cse, done(ai.slice(0, 3))), "ai-data");
  assert.equal(likelyMajor(cse, done(ai.slice(0, 3), software[0])), "ai-data", "3 and 1");
  assert.equal(likelyMajor(cse, done(ai.slice(0, 3), software)), "", "3 and 2");
  assert.equal(likelyMajor(cse, done(ai, software)), "ai-data", "4 and 2");
  assert.equal(likelyMajor(cse, {}), "");
});

test("completed, running and planned courses count for a major, each once, and failed ones do not", () => {
  const [one, two, three] = only("ai-data", 3);
  assert.equal(likelyMajor(cse, { ...done(one), [two]: { state: "running" } }, { planned: [three] }), "ai-data");
  assert.equal(likelyMajor(cse, { ...done(one), [two]: { state: "failed" } }, { planned: [three] }), "");
  assert.equal(likelyMajor(cse, done(one, two), { planned: [one, two] }), "", "planned again");
  assert.equal(likelyMajor(cse, {}, { planned: [one, two, three] }), "ai-data");
});

test("a course that several majors have counts for each of them", () => {
  const shared = Object.keys(cse.majors.items).map(id => group("BSCSE-current", "Electives", id)).reduce((all, codes) => all.filter(code => codes.includes(code)));
  assert.ok(shared.length);
  assert.equal(likelyMajor(cse, done(shared, only("ai-data", 1))), "");
  assert.equal(likelyMajor(cse, done(shared.slice(0, 1), only("ai-data", 2))), "ai-data");
});

test("a course and its lab count once for a major", () => {
  const labs = group("EEE-231", "Elective II with lab", "electronics").slice(0, 4);
  const [single] = group("EEE-231", "Elective I", "electronics").filter(code => !labs.includes(code));
  assert.equal(likelyMajor(programs["EEE-231"], done(labs)), "", "two courses with their labs are two");
  assert.equal(likelyMajor(programs["EEE-231"], done(labs, single)), "electronics");
  assert.equal(likelyMajor(programs["EEE-231"], done(labs[0], labs[2], single)), "electronics", "a lab can still be missing");
});

test("nothing is suggested with a saved or dismissed major, without a program or without majors", () => {
  const states = done(only("ai-data", 3));
  assert.equal(likelyMajor(cse, states, { major: "ai-data" }), "");
  assert.equal(likelyMajor(cse, states, { major: "software" }), "", "the saved major is not questioned");
  assert.equal(likelyMajor(cse, states, { dismissed: ["ai-data"] }), "");
  assert.equal(likelyMajor(cse, done(only("software", 3)), { dismissed: ["ai-data"] }), "software", "another one can still come up");
  assert.equal(likelyMajor(undefined, states), "");
  assert.equal(likelyMajor(programs["BSDS-233"], done(programCoursesOf("BSDS-233"))), "");
});

test("every major can be suggested", () => {
  for (const [key, value] of Object.entries(programs).filter(([, item]) => item.majors)) {
    const courses = id => [...new Set(value.categories.flatMap(({ groups = [] }) => groups.filter(item => item.major === id).flatMap(item => item.courses)))];
    for (const id of Object.keys(value.majors.items)) assert.equal(likelyMajor(value, done(courses(id))), id, `${key} ${id}`);
  }
});

test("dismissed majors belong to their program, and stay when the program changes or a backup is read", () => {
  const profile = dismissMajor({ program: "BSCSE-current", batch: "243", major: "" }, "ai-data");
  assert.deepEqual(profile, { program: "BSCSE-current", batch: "243", major: "", dismissedMajors: { "BSCSE-current": ["ai-data"] } });
  assert.deepEqual(dismissedMajors(dismissMajor(dismissMajor(profile, "software"), "software")), ["ai-data", "software"]);
  const other = changeProfile(profile, { program: "ENG" });
  assert.deepEqual([dismissedMajors(other), dismissedMajors(changeProfile(other, { program: "BSCSE-current" }))], [[], ["ai-data"]]);
  assert.deepEqual(cleanProfile(JSON.parse(JSON.stringify(profile))), profile);
  assert.deepEqual(cleanProfile({ program: "ENG", dismissedMajors: { ENG: ["<b>", 5], XYZ: ["elt"], BGE: "elt" } }), { program: "ENG", batch: "", major: "" });
  assert.deepEqual(dismissedMajors(cleanProfile()), []);
});

test("mistakes with majors stop the build", () => {
  const broken = (change, message) => {
    const data = { departments: { x: { title: "X", prefixes: ["ENG"], courses: Object.fromEntries(["ENG 1001", "ENG 1002", "ENG 1005"].map(code => [code, { name: code, credits: 3 }])) } },
      exams: { courses: {} }, offerings: {}, leftovers: {}, programs: { ENG: { curriculum: "x", source: "x", checked: "x", gaps: [],
        majors: { word: "Major", items: { a: "A" } }, categories: [{ name: "Major", choose: 1, majorNeeds: 1, groups: [{ major: "a", courses: ["ENG 1001", "ENG 1002"] }] }] } } };
    change(data.programs.ENG, data.programs.ENG.categories[0]);
    if (message) assert.throws(() => buildAll(data), message);
    else buildAll(data);
  };
  broken(() => {});
  broken((p, c) => { c.groups[0].major = "b"; }, /not in "majors"/);
  broken(p => { p.majors.items.b = "B"; }, /the major "b" has no courses/);
  broken(p => { p.majors.items = {}; }, /"majors" needs/);
  broken(p => { p.majors.items["Big one"] = "B"; }, /small letters/);
  broken((p, c) => { c.majorNeeds = 2; }, /needs more courses than/);
  broken((p, c) => { c.groups[0].needs = 3; }, /than it lists/);
  broken((p, c) => { c.groups.push({ major: "a", name: "More", needs: 0, courses: ["ENG 1001"] }); }, /twice/);
  broken((p, c) => { c.groups.push({ courses: ["ENG 1005"] }); }, /needs "major" or "name"/);
  broken((p, c) => { c.withLab = true; });
  broken((p, c) => { c.withLab = true; c.groups[0].courses = ["ENG 1001", "ENG 1005"]; }, /lab of ENG 1001/);
});

test("the line below a title names the program and the batch that are known", () => {
  assert.equal(programLine("BSCSE-current", "231"), "B.Sc. in CSE, batch 231");
  assert.equal(programLine("BSCSE-current", ""), "B.Sc. in CSE");
  assert.equal(programLine("", "231"), "Batch 231");
  assert.equal(programLine(undefined, ""), "");
});
