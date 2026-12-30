import assert from "node:assert/strict";
import test from "node:test";
import { createExamCheck } from "../src/background/exam-check.js";
import { catalogLayers, catalogRevision, mergeLayers } from "../src/shared/catalog.js";
import { myChanges } from "../src/shared/catalog-page.js";
import { compareRoutines, readCsv, readSheet, ROUTINE_PAGE, routineLinks } from "../src/shared/exam-check.js";
import { checkText, slotReview, slotStrip } from "../src/shared/exam-page.js";
import { isExamRoutine } from "../src/shared/ucam-page.js";
import { testService } from "./helpers.js";

// Made-up routines in the three layouts of UIU's sheets.
const times = "Day,Morning (Time 1),,,Noon (Time 2),,,Afternoon (Time 3),";
const business = (term = "Spring 2027") => `"Tentative Exam Routine, BBA & more",,,,,,,,\r
${term} Trimester,,,,,,,,\r
,,,,,,,,\r
${times}\r
1,AAA 1001,First,,AAA 1002,"Second, with a comma",,AAA 1003,Third\r
1,"AAA 1004/\r
 AAA 1005","Fourth/ ""Fifth""",,,,,,\r
,,,,,,,,\r
2,AAA 2001,One,,AAA 2002,Two,,AAA 2003,Three\r
3,AAA 3001,One,,AAA 3001,One,,AAA 3003,Three\r
4,AAA 4001,One,,AAA 4002,Two,,AAA 4003,Three\r
5,AAA 5001,One,,,,,AAA 1003,On another day too\r
,Day,Slot 1,,,Slot 2,,,Slot 3\r
,Friday,08:30 am,,,11.00 am,,,02.30 pm`;
const cse = `MID EXAM,,,REVISED EXAM TEMPLATE FOR SPRING 2027 TRIMESTER,,,,FINAL EXAM,,
Day,Time,,Courses,,,,Day,Time,
Day 1,T1,9:00 -11:00 AM,BBB 101/ BBB 1001 (BSCSE/BSDS),,BBB 1002(BSCSE) CCC 1002 (BSDS),,Day 1,T1,9:00 -11:00 AM
,T2,11:45 -1:45 PM,BBB 1003 (Only Final Exam),,,,,T2,11:45 -1:45 PM
,T3,2:30 - 4:30 PM,,,BBB 1004,,,T3,2:30 - 4:30 PM
Day 2,T1,9:00 -11:00 AM,BBB 2001,,BBB 2002,,Day 2,T1,9:00 -11:00 AM
Day 3,T1,9:00 -11:00 AM,BBB 3001,,,,Day 3,T1,9:00 -11:00 AM
Day 4,T2,11:45 -1:45 PM,BBB 4001,,BBB 4002,,Day 4,T2,11:45 -1:45 PM
Day 5,T1,9:00 -11:00 AM,BBB 5001,,BBB 5002,,Day 5,T1,9:00 -11:00 AM
,,Notes about BBB 9999 and students from Fall 2018 Trimester,,,,,,,`;
const slots = "Time 1,Time 2,Time 3";
const eee = `,Department of EEE,,,,,,,,,,,,,
Trimester: Spring 2027,,,,,,,,,,,,,,
"Mid/
 Final",,Day 1,,,Day 2,,,Day 3,,,Day 4,,,"Mid/
 Final"
,,${slots},${slots},${slots},${slots},
Trimester,1,DDD 1001,,,,"DDD
 1002",,,,DDD 1003,DDD 1004,,,1
,2,,DDD 2001,,DDD 2002,,,DDD 2003,,,,DDD 2004,,2
,3,,,DDD 3001,,,DDD 3002,,DDD 3003,,,,"DDD
 3004",3
Time 1: 9:00 AM - 11:00 AM,,,,,,,,,,,,,,`;

const all = text => Object.fromEntries(readSheet(text).slots);
const catalogOf = (...texts) => Object.fromEntries(texts.flatMap(text => Object.entries(all(text)))
  .map(([code, [examDay, examSlot]]) => [code, { name: "Course " + code, examDay, examSlot }]));
const layersOf = (shared, more = {}) => catalogLayers(shared, more);
const exam = course => [course.examDay, course.examSlot];
const spring = "271";

test("exam check: only the published sheets of the page are loaded, as CSV", () => {
  const frame = src => `<iframe id="a" src="${src}" height="400"></iframe>`;
  const sheet = "https://docs.google.com/spreadsheets/d/e/2PACX-made_up";
  assert.deepEqual(routineLinks([sheet + "/pubhtml", sheet + "/pubhtml", sheet + "2/pubhtml?gid=7&amp;single=true", "https://example.com/spreadsheets/d/e/x/pubhtml",
    "https://docs.google.com.example.com/spreadsheets/d/e/x/pubhtml", "http://docs.google.com/spreadsheets/d/e/x/pubhtml"].map(frame).join("\n")),
  [sheet + "/pub?output=csv", sheet + "2/pub?output=csv&single=true&gid=7"]);
  assert.deepEqual(routineLinks("<p>Sign in</p>"), []);
});

test("exam check: CSV cells with commas, quotes and line breaks", () => {
  assert.deepEqual(readCsv('a,"b, ""c""",\r\n"d\r\n  e",,f'), [["a", 'b, "c"', ""], ["d e", "", "f"]]);
});

test("exam check: reads the business and English layout", () => {
  const sheet = readSheet(business());
  assert.equal(sheet.term, spring);
  assert.deepEqual(sheet.slots.get("AAA 1002"), ["Day 1", "T2"]);
  assert.deepEqual([sheet.slots.get("AAA 1004"), sheet.slots.get("AAA 1005")], [["Day 1", "T1"], ["Day 1", "T1"]]);
  assert.deepEqual(sheet.slots.get("AAA 3001"), ["Day 3", ""], "several slots of one day have no slot in the catalog either");
  assert.equal(sheet.slots.has("AAA 1003"), false, "on two days it is not clear which one counts");
  assert.equal(sheet.slots.size, 13);
});

test("exam check: reads the CSE and Data Science layout", () => {
  const sheet = readSheet(cse);
  assert.equal(sheet.term, spring, "not the older trimester in the notes");
  assert.deepEqual(Object.fromEntries(sheet.slots), {
    "BBB 1001": ["Day 1", "T1"], "BBB 1002": ["Day 1", "T1"], "CCC 1002": ["Day 1", "T1"], "BBB 1003": ["Day 1", "T2"], "BBB 1004": ["Day 1", "T3"],
    "BBB 2001": ["Day 2", "T1"], "BBB 2002": ["Day 2", "T1"], "BBB 3001": ["Day 3", "T1"], "BBB 4001": ["Day 4", "T2"], "BBB 4002": ["Day 4", "T2"],
    "BBB 5001": ["Day 5", "T1"], "BBB 5002": ["Day 5", "T1"]
  });
});

test("exam check: reads the EEE layout", () => {
  const sheet = readSheet(eee);
  assert.equal(sheet.term, spring);
  assert.deepEqual(Object.fromEntries(sheet.slots), {
    "DDD 1001": ["Day 1", "T1"], "DDD 1002": ["Day 2", "T2"], "DDD 1003": ["Day 3", "T3"], "DDD 1004": ["Day 4", "T1"],
    "DDD 2001": ["Day 1", "T2"], "DDD 2002": ["Day 2", "T1"], "DDD 2003": ["Day 3", "T1"], "DDD 2004": ["Day 4", "T2"],
    "DDD 3001": ["Day 1", "T3"], "DDD 3002": ["Day 2", "T3"], "DDD 3003": ["Day 3", "T2"], "DDD 3004": ["Day 4", "T3"]
  });
});

test("exam check: a routine that is not laid out as expected is not read", () => {
  assert.equal(readSheet("<html>Sorry, the file is not there</html>"), null);
  assert.equal(readSheet(business("Next")), null, "no trimester");
  assert.equal(readSheet(business().replace("Noon (Time 2)", "Noon")), null, "a slot without its column");
  assert.equal(readSheet(eee.replace(slots, "Time 1,Time 3,Time 2")), null, "slots in another order");
  assert.equal(readSheet(business().split("\r\n").slice(0, 7).join("\r\n")), null, "only one day");
});

test("exam check: finds what changed, and nothing when all is the same", () => {
  const shared = catalogOf(business(), cse, eee);
  assert.deepEqual(compareRoutines([business(), cse, eee], layersOf(shared), spring), { term: spring, read: 3, failed: 0, changes: [] });
  const moved = cse.replace("BBB 4002", "").replace("BBB 1003 (Only Final Exam)", "BBB 4002");
  assert.deepEqual(compareRoutines([business(), moved, eee], layersOf(shared), spring).changes, [{ code: "BBB 4002", now: ["Day 1", "T2"], own: false }],
    "BBB 1003 is missing from the routine and keeps its slot");
});

test("exam check: a routine of an older trimester is left out", () => {
  const shared = { ...catalogOf(cse), "AAA 1001": { name: "Moved since", examDay: "Day 6", examSlot: "T3" } };
  const old = business("Fall 2026");
  assert.deepEqual(compareRoutines([old, cse], layersOf(shared), spring), { term: spring, read: 1, failed: 0, changes: [] });
  assert.deepEqual(compareRoutines([old, cse], layersOf(shared)).changes, [], "also when only UCAM's other routines say what is new");
  assert.equal(compareRoutines([old.replace("Noon (Time 2)", "Noon"), cse], layersOf(shared), spring).failed, 0, "an old one in another layout is no problem");
  const none = compareRoutines([old], layersOf(shared), spring);
  assert.deepEqual([none.read, none.failed, checkText(none, () => false).title], [0, 0, "UCAM has no newer exam routine."]);
});

test("exam check: a routine where most courses moved was not read right, unless it is for a new trimester", () => {
  const shifted = eee.replace("Day 1,,,Day 2,,,Day 3,,,Day 4", "Day 2,,,Day 3,,,Day 4,,,Day 5");
  const layers = layersOf(catalogOf(cse, eee));
  const same = compareRoutines([cse, shifted, null], layers, spring);
  assert.deepEqual([same.read, same.failed, same.changes], [1, 2, []]);
  const later = compareRoutines([shifted.replace("Spring 2027", "Summer 2027"), cse], layers, spring);
  assert.deepEqual([later.term, later.read, later.changes.length], ["272", 1, 12]);
});

test("exam check: courses on which two routines disagree, and courses the catalog does not have, are left out", () => {
  const shared = catalogOf(cse, eee);
  const other = cse.replace("BBB 2002", "BBB 2002 DDD 1001 EEE 7777");
  assert.deepEqual(compareRoutines([other, eee], layersOf(shared), spring).changes, []);
});

test("exam check: an exam the student edited is compared too and marked as theirs, a removed course is left out", () => {
  const shared = catalogOf(cse);
  const moved = cse.replace("BBB 2001,,BBB 2002", ",,").replace(",,BBB 1004", "BBB 2001,,BBB 1004 BBB 2002");
  const userCourses = { "BBB 2001": { ...shared["BBB 2001"], examDay: "Day 5", examSlot: "T1" }, "BBB 2002": { ...shared["BBB 2002"], name: "My name for it" } };
  assert.deepEqual(compareRoutines([moved], layersOf(shared, { userCourses }), spring).changes,
    [{ code: "BBB 2001", now: ["Day 1", "T3"], own: true }, { code: "BBB 2002", now: ["Day 1", "T3"], own: false }]);
  assert.deepEqual(compareRoutines([moved], layersOf(shared, { userCourses, softDeletedCourses: ["BBB 2002"] }), spring).changes, [{ code: "BBB 2001", now: ["Day 1", "T3"], own: true }]);
});

test("exam check: an edited exam that differs is found while UCAM and the catalog agree", () => {
  const shared = catalogOf(cse);
  const edited = code => [code, { ...shared[code], examDay: "Day 7", examSlot: "T3" }];
  const one = compareRoutines([cse], layersOf(shared, { userCourses: Object.fromEntries([edited("BBB 3001")]) }), spring);
  assert.deepEqual(one.changes, [{ code: "BBB 3001", now: ["Day 3", "T1"], own: true }]);
  assert.deepEqual(checkText(one, () => true), { title: "1 course you edited differs from UCAM", text: "Your exam slot stays unless you choose UCAM's in the review." });
  const many = compareRoutines([cse], layersOf(shared, { userCourses: Object.fromEntries(Object.keys(shared).slice(0, 8).map(edited)) }), spring);
  assert.deepEqual([many.failed, many.changes.length], [0, 8], "many edits do not make a routine look broken");
  const both = checkText({ term: spring, read: 1, failed: 0, changes: [{ code: "A 1", own: false }, { code: "B 1", own: true }] }, code => code === "A 1");
  assert.deepEqual(both, { title: "1 course changed", text: "In UCAM's exam routines for Spring 2027. 1 is in your courses or plan. 1 course you edited differs too. Review to choose." });
});

test("exam strip: only on the exam routine page, and in the words of what is left to update", () => {
  assert.ok(isExamRoutine(ROUTINE_PAGE) && isExamRoutine(ROUTINE_PAGE + "?x=1"));
  assert.ok(!isExamRoutine("https://ucam.uiu.ac.bd/Student/Other.aspx") && !isExamRoutine("https://example.com/Student/ExamRoutineViewer.aspx"));
  const [plain, mine, own] = [{ code: "A 1", own: false }, { code: "A 2", own: false }, { code: "B 1", own: true }];
  const isMine = code => code === "A 2";
  const say = (...args) => Object.values(slotStrip(...args)).join(" ");
  assert.equal(say([plain, mine, own], 0, isMine), "2 tentative exam slots here differ from the extension. 1 is in your courses or plan. 1 course you edited differs too.");
  assert.equal(say([plain], 0, isMine), "1 tentative exam slot here differs from the extension. ");
  assert.equal(say([mine], 0, null), "1 tentative exam slot here differs from the extension. ", "My courses is switched off for websites");
  assert.equal(say([own], 0, isMine), "1 course you edited differs from this page. Your exam slot stays unless you choose UCAM's in the review.");
  assert.equal(say([own], 2, isMine), "2 exam slots updated. 1 course you edited differs from this page.");
  assert.equal(say([], 1, isMine).trim(), "1 exam slot updated.");
});

test("exam strip: the review names both slots, the student's courses first and those they edited next", () => {
  const changes = [{ code: "A 1", now: ["Day 1", "T1"], own: false }, { code: "A 2", now: ["Day 2", ""], own: false }, { code: "B 1", now: ["Day 5", "T3"], own: true }];
  const courses = { "A 1": { name: "One" }, "A 2": { name: "Two", examDay: "Day 3", examSlot: "T2" }, "B 1": { name: "Three", examDay: "Day 5", examSlot: "T1" } };
  assert.deepEqual(slotReview(changes, code => courses[code], code => code === "A 2").map(row => Object.values(row)), [
    ["A 2", false, "Two (A 2)", "Now: Day 3, Slot T2", "On UCAM: Day 2"],
    ["B 1", true, "Three (B 1)", "Your edit: Day 5, Slot T1", "On UCAM: Day 5, Slot T3"],
    ["A 1", false, "One (A 1)", "Now: Exam time not listed", "On UCAM: Day 1, Slot T1"]]);
});

test("exam check: a course the student added is compared as well", () => {
  const { "CCC 1002": _, ...shared } = catalogOf(cse);
  const find = course => compareRoutines([cse], layersOf(shared, { userCourses: { "CCC 1002": course } }), spring).changes;
  assert.deepEqual(find({ name: "Mine", examDay: "Day 2", examSlot: "T2" }), [{ code: "CCC 1002", now: ["Day 1", "T1"], own: true }]);
  assert.deepEqual(find({ name: "Mine" }), [{ code: "CCC 1002", now: ["Day 1", "T1"], own: false }], "there is no exam of theirs to keep");
});

// The slots a student took over, through the real catalog service.
const A = "BBB 2001";
const bundled = { [A]: { name: "Course", examDay: "Day 2", examSlot: "T1", prerequisites: [] }, "BBB 2002": { name: "Other", examDay: "Day 2", examSlot: "T1", prerequisites: [] } };
const now = ["Day 6", "T3"];
const take = { type: "SAVE_EXAM_SLOTS", term: spring, changes: [{ code: A, now }] };

test("live slots: saved apart from everything the student has, and reverted with one message", async () => {
  const own = {
    examRecords: { term: spring, kind: "final", exams: [{ code: A, date: "2027-04-20", start: 540, end: 660, room: "305" }] },
    courseRecords: { term: spring, order: [A], courses: { [A]: { section: "B", room: "402", note: "Bring a calculator" } } },
    userCourses: { "BBB 2002": { ...bundled["BBB 2002"], name: "My name for it" } }
  };
  const { send, service, state } = testService(own, { bundled });
  await service.rebuild();
  const before = structuredClone(state);
  assert.deepEqual(await send(take), { ok: true, codes: [A] });
  assert.deepEqual(exam(state.courses[A]), now);
  assert.deepEqual(state.liveExams, { term: spring, savedAt: 1000, slots: { [A]: { was: ["Day 2", "T1"], now, accepted: true } } });
  for (const key of Object.keys(own)) assert.deepEqual(state[key], before[key], key);
  const other = "BBB 2002";
  await send({ ...take, changes: [{ code: other, now }] });
  assert.deepEqual(await send({ type: "REVERT_EXAM_SLOTS", code: A }), { ok: true });
  assert.deepEqual(exam(state.courses[A]), ["Day 2", "T1"]);
  assert.deepEqual(exam(state.courses[other]), now);
  assert.deepEqual(Object.keys(state.liveExams.slots), [other]);
  assert.deepEqual(await send({ type: "REVERT_EXAM_SLOTS", code: other }), { ok: true });
  assert.deepEqual([state.liveExams, state.courses], [null, before.courses]);
  for (const key of Object.keys(own)) assert.deepEqual(state[key], before[key], key);
});

test("live slots: broken ones are refused, and a slot that is back to the catalog's needs no entry", async () => {
  const { send, state } = testService({}, { bundled });
  for (const changes of [null, [], [{ code: A, now: ["Soon", "T3"] }], [{ code: "?", now }], [{ code: A }]]) assert.equal((await send({ ...take, changes })).ok, false);
  await send(take);
  await send({ ...take, changes: [{ code: A, now: ["Day 2", "T1"] }] });
  assert.deepEqual([state.liveExams, exam(state.courses[A])], [null, ["Day 2", "T1"]]);
});

test("live slots: a newer catalog that changes the exam wins for good, and undoing that update brings the slot back", async () => {
  const { remote, send, state, updates } = testService({}, { bundled });
  await send(take);
  await remote.publish({ ...bundled, "BBB 2002": { ...bundled["BBB 2002"], name: "Renamed" } });
  await updates.check();
  assert.deepEqual(exam(state.courses[A]), now, "an update that says nothing new about this exam leaves the slot");
  await remote.publish({ ...bundled, [A]: { ...bundled[A], examDay: "Day 7", examSlot: "T2" } });
  await updates.check();
  assert.deepEqual([exam(state.courses[A]), state.liveExams], [["Day 7", "T2"], null]);
  await send({ type: "UNDO_UPDATE" });
  assert.deepEqual(exam(state.courses[A]), now);
  await remote.publish({ ...bundled, [A]: { ...bundled[A], examDay: "Day 7", examSlot: "T1" } });
  await updates.check();
  await remote.publish(bundled);
  await updates.check();
  assert.deepEqual(exam(state.courses[A]), ["Day 2", "T1"], "the old slot does not come back later");
});

test("live slots: editing a course does not make the slot the student's, and an exam they type does", async () => {
  const { send, state } = testService({}, { bundled });
  await send(take);
  const edit = incoming => send({ type: "EDIT_COURSE", code: A, previous: state.courses[A], incoming: { ...state.courses[A], ...incoming } });
  await edit({ name: "My name for it" });
  assert.deepEqual([state.courses[A].name, exam(state.courses[A])], ["My name for it", now]);
  assert.deepEqual(exam(state.userCourses[A]), ["Day 2", "T1"]);
  await edit({ examDay: "Day 1", examSlot: "T1" });
  assert.deepEqual([exam(state.courses[A]), state.liveExams], [["Day 1", "T1"], null]);
  await send(take);
  assert.deepEqual(exam(state.courses[A]), ["Day 1", "T1"], "UCAM does not replace what they typed");
});

const chosen = { ...take, changes: [{ code: A, now, own: true }] };
const typed = { [A]: { ...bundled[A], examDay: "Day 5", examSlot: "T1" } };

test("exam updates only replace a personal slot after the student selects it", async () => {
  const { send, service, state } = testService({ userCourses: typed }, { bundled });
  await service.rebuild();
  assert.deepEqual([await send(take), exam(state.courses[A])], [{ ok: true, codes: [] }, ["Day 5", "T1"]]);
  assert.deepEqual([await send(chosen), exam(state.courses[A])], [{ ok: true, codes: [A] }, now]);
  assert.deepEqual(state.userCourses, {}, "the replaced slot is no longer a personal edit");
  await service.rebuild();
  assert.deepEqual(exam(state.courses[A]), now, "also after a restart");
  await send({ type: "EDIT_COURSE", code: A, previous: state.courses[A], incoming: { ...state.courses[A], name: "My name for it" } });
  assert.deepEqual([exam(state.courses[A]), exam(state.userCourses[A])], [now, ["Day 2", "T1"]]);
  await send({ type: "REVERT_EXAM_SLOTS", code: A });
  assert.deepEqual(exam(state.courses[A]), ["Day 2", "T1"]);
  assert.equal(state.liveExams, null);
  assert.deepEqual(myChanges(catalogLayers(bundled, state)).edited, [A], "the rename remains under Edited by me");
});

test("live slots: UCAM's slot can be chosen over an edit when it is the one of the catalog", async () => {
  const { send, state, writes, service } = testService({ userCourses: typed }, { bundled });
  await send({ ...chosen, changes: [{ code: A, now: ["Day 2", "T1"], own: true }] });
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].userCourses, {});
  assert.equal(writes[0].liveExams, null);
  assert.deepEqual(exam(writes[0].courses[A]), ["Day 2", "T1"]);
  await service.rebuild();
  assert.deepEqual([exam(state.courses[A]), state.liveExams, state.userCourses], [["Day 2", "T1"], null, {}]);
});

test("live slots: one chosen over an edit ends with a reset of the edits, and with a newer catalog", async () => {
  const { remote, send, state, updates } = testService({ userCourses: typed }, { bundled });
  await send(chosen);
  const layers = catalogLayers(bundled, state);
  await send({ type: "RESET_CATALOG", revision: catalogRevision(layers), revertedCodes: [A] });
  assert.deepEqual([exam(state.courses[A]), state.liveExams.slots[A].accepted], [now, true]);
  assert.deepEqual(myChanges(catalogLayers(bundled, state)).edited, [], "the accepted UCAM slot is separate from personal edits");
  await send({ type: "EDIT_COURSE", code: A, previous: state.courses[A], incoming: typed[A] });
  await send(chosen);
  await remote.publish({ ...bundled, [A]: { ...bundled[A], examDay: "Day 7", examSlot: "T2" } });
  await updates.check();
  assert.deepEqual([exam(state.courses[A]), state.liveExams], [["Day 7", "T2"], null], "the newer published slot supersedes the accepted UCAM slot");
});

test("live slots: the popup sees the same courses as the pages", async () => {
  const { send, state } = testService({}, { bundled });
  await send(take);
  assert.deepEqual(JSON.stringify(mergeLayers(catalogLayers(bundled, state))), JSON.stringify(state.courses));
});

const page = `<iframe src="https://docs.google.com/spreadsheets/d/e/one/pubhtml"></iframe><iframe src="https://docs.google.com/spreadsheets/d/e/two/pubhtml"></iframe>`;
function checker(files) {
  const asked = [];
  const { handle } = createExamCheck({
    async fetchText(address) { asked.push(address); if (!(address in files)) throw new Error("HTTP 404"); return files[address]; },
    readLayers: async () => layersOf(catalogOf(cse)), readOfferings: async () => ({ "BSCSE-current": { term: spring, courses: [] } }), log: {}
  });
  return { asked, handle };
}
const one = "https://docs.google.com/spreadsheets/d/e/one/pub?output=csv";

test("exam check: loads the page and its sheets once per press, and goes on without one that is missing", async () => {
  const { asked, handle } = checker({ [ROUTINE_PAGE]: page, [one]: cse });
  const [first, second] = await Promise.all([handle(), handle()]);
  assert.deepEqual(first, { ok: true, term: spring, read: 1, failed: 1, changes: [] });
  assert.equal(second, first);
  assert.equal(asked.length, 3);
  assert.deepEqual(checkText(first, () => false), { title: "No changes found.", text: "Checked 1 exam routine for Spring 2027. 1 exam routine could not be read." });
});

test("exam check: says why there is no answer", async () => {
  assert.match((await checker({}).handle()).validationError, /did not answer/);
  assert.match((await checker({ [ROUTINE_PAGE]: "<p>Closed</p>" }).handle()).validationError, /shows no exam routines/);
  assert.match((await checker({ [ROUTINE_PAGE]: page, [one]: "?" }).handle()).validationError, /could not be read/);
});
