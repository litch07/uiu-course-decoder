import assert from "node:assert/strict";
import test from "node:test";
import { cleanPlan } from "../src/shared/course-plan.js";
import { cleanRecords } from "../src/shared/course-records.js";
import { cleanExams } from "../src/shared/exam-records.js";
import { classesStep, startStrip } from "../src/shared/page-save.js";
import { cleanAcademicRecord } from "../src/shared/record.js";
import { missedRows, parseRoutine } from "../src/shared/routine-import.js";
import { fixture, testService } from "./helpers.js";

const NOW = new Date(2026, 11, 22, 10).getTime();
const at = (day, start, end, room = "") => ({ day, start, end, room });
const course = (code, section, ...meetings) => ({ code, title: "", section, group: "", credits: null, meetings });
const one = course("CSE 1111", "A", at("Sat", 510, 590), at("Tue", 510, 590));
const two = course("CSE 1112", "A", at("Sun", 840, 990));
const keep = (term, ...courses) => cleanRecords({ term, importedAt: new Date(2026, 11, 21).getTime(), sources: ["ucam"], order: courses.map(({ code }) => code),
  courses: Object.fromEntries(courses.map(item => [item.code, item])) });
const roomy = ({ meetings, ...item }, room, more = {}) => ({ ...item, meetings: meetings.map(meeting => ({ ...meeting, room })), ...more });
const none = cleanExams(null);
const step = (saved, courses, { term = "263", answer = null, missed = 0, exams = none } = {}) =>
  classesStep({ saved, routine: { term, courses }, missed, exams, now: NOW }, answer);
const labels = strip => strip.buttons.map(({ label }) => label);
const say = strip => [strip.title, strip.text].filter(Boolean).join(" ");
const press = (strip, label) => {
  const { answer, asks, codes } = strip.buttons.find(button => button.label === label).act;
  return { choice: answer, asks, codes };
};

test("the first classes are saved with one click when everything was read", () => {
  const first = step(cleanRecords(null), [one, two]);
  assert.deepEqual([first.values.courseRecords.order, first.asksMore], [["CSE 1111", "CSE 1112"], false]);
  assert.equal(say(first.done("x")), "2 courses saved. UCAM shows no rooms.");
  assert.deepEqual([labels(first.done("x")), labels(first.done(""))], [["Add rooms", "Undo", "View classes"], ["Add rooms", "View classes"]], "no Undo that cannot work");
});

test("what was not read is checked in the review page and never saved", () => {
  const empty = cleanRecords(null);
  const clash = course("CSE 2213", "A", at("Sat", 540, 620));
  for (const [courses, options, text] of [[[one], { term: "" }, "1 thing"], [[one, course("CSE 2213", "A")], {}, "1 thing"], [[one, clash], {}, "1 thing"],
    [[one, clash], { term: "", missed: 2 }, "4 things"]]) {
    const { values, strip } = step(empty, courses, options);
    assert.deepEqual([values, strip.text, labels(strip)], [undefined, `Please check ${text} before saving.`, ["Review"]]);
  }
  assert.ok(step(empty, [one, { ...course("CSE 4000A", ""), group: "263-101-B" }]).values, "projects have no class time");
});

test("nothing changed says since when", () => {
  assert.equal(step(keep("263", roomy(one, "305")), [one]).strip.text, "Nothing changed since 21 Dec.");
  assert.match(step(keep("263", roomy(one, "305")), [one], { missed: 1 }).strip.text, /^Please check 1 thing/, "a row that was not understood can be a change");
});

test("a change that replaces something is named and asked about", () => {
  const saved = keep("263", roomy(one, "305", { faculty: "ABC", note: "x" }), two);
  const { values, strip } = step(saved, [{ ...one, section: "B" }, two]);
  assert.equal(values, undefined);
  assert.equal(say(strip), "1 change: CSE 1111 is now in section B, Sat and Tue, 8:30 AM to 9:50 AM. Its room, faculty and note belong to the old section and are not kept.");
  assert.deepEqual(labels(strip), ["Not now", "Save change"]);
  const answered = step(saved, [{ ...one, section: "B" }, two], { answer: press(strip, "Save change") });
  assert.deepEqual([answered.values.courseRecords.courses["CSE 1111"].section, say(answered.done("x"))], ["B", "1 change saved. UCAM shows no rooms."]);
  assert.ok(step(saved, [{ ...one, section: "C" }, two], { answer: press(strip, "Save change") }).strip, "the page changed after the question");
  const moved = { ...one, meetings: [at("Sat", 610, 690), at("Tue", 610, 690)] };
  assert.equal(say(step(saved, [moved, two]).strip), "1 change: CSE 1111 moved to Sat and Tue, 10:10 AM. Saving removes your CSE 1111 class time: Sat and Tue, 8:30 AM to 9:50 AM. Its old room was 305. Add the new one.");
});

test("a change that replaces nothing is saved at once", () => {
  const byHand = keep("263", course("CSE 1111", ""), roomy(two, "401"));
  const filled = step(byHand, [one, two]);
  assert.equal(say(filled.done("x")), "1 change saved. CSE 1111 has no room yet.");
  assert.deepEqual(filled.done("x").buttons[0], { label: "Add room", act: { open: "class-edit/CSE 1111" }, main: false });
  assert.match(say(step(keep("263", roomy(one, "305")), [one, two]).done("x")), /^CSE 1112 added\./);
});

test("more than three changes open the review page", () => {
  const many = ["1", "2", "3", "4"].map((digit, index) => course("CSE 111" + digit, "A", at("Sat", 500 + index * 100, 580 + index * 100)));
  const { strip } = step(keep("263", ...many), many.map(item => ({ ...item, section: "B" })));
  assert.deepEqual([say(strip), labels(strip)], ["4 changes. Review them before saving.", ["Review"]]);
  assert.equal(step(keep("263", one, ...many.map((item, index) => ({ ...item, code: "MATH 111" + index }))), [one]).strip.title, "4 courses are not in UCAM any more.");
});

test("a course that is not in UCAM any more stays without an answer, and its exam goes with it", () => {
  const exams = cleanExams({ exams: [{ code: "CSE 1112", date: "2027-01-25", start: 540, end: 660 }] });
  const saved = keep("263", one, two);
  const { values, strip } = step(saved, [one], { exams });
  assert.deepEqual([values, strip.text, labels(strip)], [undefined,
    "CSE 1112 is not in UCAM any more. If you remove it, its saved exam on Mon, 25 Jan is also removed.", ["Remove it", "Keep it"]]);
  assert.equal(strip.buttons[1].act.show.text, "CSE 1112 stays in My courses.");
  const removed = step(saved, [one], { exams, answer: press(strip, "Remove it") });
  assert.deepEqual([removed.values.courseRecords.order, removed.values.examRecords.exams, say(removed.done("x"))], [["CSE 1111"], [], "CSE 1112 removed. 1 saved exam was also removed."]);
  const both = step(saved, [one, course("CSE 2213", "C", at("Wed", 510, 590))]);
  assert.deepEqual([both.asksMore, both.values.courseRecords.order.length], [true, 3]);
  assert.match(say(both.done("x")), /^CSE 2213 added\. CSE 1112 is not in UCAM any more\.$/);
});

test("another trimester asks before it replaces the classes", () => {
  const saved = keep("263", one);
  const { strip } = step(saved, [two], { term: "271" });
  assert.deepEqual([strip.text, labels(strip)], ["This replaces your Fall 2026 classes with Spring 2027.", ["Not now", "Replace"]]);
  assert.deepEqual(step(saved, [two], { term: "271", answer: press(strip, "Replace") }).values.courseRecords.order, ["CSE 1112"]);
});

test("an older trimester lists what would be lost, and keeping it is the main button", () => {
  const saved = keep("271", roomy(one, "305", { faculty: "ABC", note: "bring a calculator" }), course("MATH 1151", ""));
  const { values, strip } = step(saved, [two], { term: "263" });
  assert.equal(values, undefined);
  assert.equal(say(strip), "Older trimester. UCAM shows Fall 2026, which is older than your saved Spring 2027 classes. Replacing removes them with their class times, " +
    "including any course you added yourself: CSE 1111 (section A, room 305, faculty, note), MATH 1151.");
  assert.equal(JSON.stringify(strip).includes("calculator"), false, "a note is not put on UCAM's page");
  assert.deepEqual(strip.buttons.map(({ label, main }) => [label, main]), [["Replace", false], ["Keep saved", true]]);
  assert.equal(strip.buttons[1].act.show.text, "Your Spring 2027 classes are kept.");
  assert.deepEqual(step(saved, [two], { term: "263", answer: press(strip, "Replace") }).values.courseRecords.order, ["CSE 1112"]);
});

test("a class time added by hand is named before it is removed", () => {
  const lab = at("Thu", 660, 760, "Lab 4");
  const saved = keep("263", { ...roomy(one, "305"), meetings: [...roomy(one, "305").meetings, lab] });
  const { values, strip } = step(saved, [one]);
  assert.equal(values, undefined);
  assert.equal(say(strip), "1 change: Saving removes your CSE 1111 class time: Thu, 11:00 AM to 12:40 PM, Lab 4.");
  assert.match(say(step(saved, [{ ...one, section: "B" }]).strip), /Saving removes your CSE 1111 class time: Thu, 11:00 AM to 12:40 PM, Lab 4\.$/);
  const answered = step(saved, [one], { answer: press(strip, "Save change") });
  assert.deepEqual(answered.values.courseRecords.courses["CSE 1111"].meetings.map(({ day }) => day), ["Sat", "Tue"]);
});

test("rows of the class routine that were not understood are counted", () => {
  const text = fixture("ucam-paste.txt");
  const missed = value => missedRows(value, parseRoutine(value));
  assert.equal(missed(text), 0);
  assert.equal(missed(text + "\nCSE 2213 (A)\tTo be announced"), 1);
  assert.equal(missed(text + "\nLab group\t02:00 PM-04:30 PM"), 1);
});

const capture = text => ({ status: "ok", term: "263", text, titles: {} });
const routineText = "Saturday\nCSE 1111 (A)\t08:30 AM-09:50 AM\nTuesday\nCSE 1111 (A)\t08:30 AM-09:50 AM";

test("Undo puts the classes back until something newer is saved", async () => {
  const { send, state, session } = testService({ pendingImport: capture("old") }, { now: () => NOW });
  const first = await send({ type: "SAVE_PAGE", capture: capture(routineText) });
  assert.deepEqual([first.saved, state.courseRecords.order, state.pendingImport], [true, ["CSE 1111"], null]);
  assert.equal(JSON.stringify(first).includes("before"), false, "the earlier data is not handed to the page");
  assert.ok(session.undo.classes);
  assert.deepEqual(await send({ type: "CAN_UNDO", id: first.undo }), { ok: true });
  assert.deepEqual(await send({ type: "UNDO_SAVE", id: first.undo }), { ok: true, kind: "classes" });
  assert.equal("courseRecords" in state, false, "nothing was saved before");
  assert.equal((await send({ type: "UNDO_SAVE", id: first.undo })).ok, false, "only once");

  const { undo } = await send({ type: "SAVE_PAGE", capture: capture(routineText) });
  await send({ type: "SAVE_COURSE_RECORD", code: "CSE 1111", record: { ...one, note: "Mine" } });
  assert.deepEqual(await send({ type: "CAN_UNDO", id: undo }), { ok: false });
  assert.deepEqual(await send({ type: "UNDO_SAVE", id: undo }), { ok: false, changed: true });
  assert.equal(state.courseRecords.courses["CSE 1111"].note, "Mine");
  assert.deepEqual(await send({ type: "CAN_UNDO", id: "" }), { ok: false });
});

test("each kind keeps its own Undo", async () => {
  const { send, state } = testService({}, { now: () => NOW });
  const classes = await send({ type: "SAVE_PAGE", capture: capture(routineText) });
  const plan = await send({ type: "SAVE_PAGE", capture: { kind: "plan", term: "271", courses: [{ code: "CSE 1111" }] } });
  assert.equal((await send({ type: "UNDO_SAVE", id: classes.undo })).ok, true);
  assert.deepEqual(state.draftCourses.order, ["CSE 1111"]);
  assert.equal((await send({ type: "UNDO_SAVE", id: plan.undo })).ok, true);
});

test("the popup saves only what needs no question", async () => {
  const { send, state } = testService({ courseRecords: keep("263", two) }, { now: () => NOW });
  const text = routineText;
  assert.deepEqual(await send({ type: "SAVE_PAGE", capture: capture(text), safeOnly: true }), { ok: true, review: true });
  assert.deepEqual(state.courseRecords.order, ["CSE 1112"], "a course is missing in UCAM, so nothing is saved yet");
  assert.deepEqual(await send({ type: "SAVE_PAGE", capture: capture("Nothing here") }), { ok: false, empty: true });
});

test("the plan takes new courses and asks about those that left UCAM", async () => {
  const plan = cleanPlan({ term: "271", order: ["CSE 1111", "CSE 1112", "ENG 1011"], courses: { "CSE 1111": { taken: true }, "CSE 1112": { taken: true } } });
  const { send, state } = testService({ draftCourses: plan }, { now: () => NOW });
  const save = (term, codes, answer) => send({ type: "SAVE_PAGE", capture: { kind: "plan", term, courses: codes.map(code => ({ code })) }, answer });
  assert.match((await save("271", ["CSE 1111", "CSE 1112"])).strip.text, /^Nothing changed/);
  const { strip } = await save("271", ["CSE 1111", "CSE 2213"]);
  assert.equal(say(strip), "CSE 2213 added to My plan. CSE 1112 is not taken in UCAM any more.", "ENG 1011 was added by hand and stays");
  assert.deepEqual(state.draftCourses.order, ["CSE 1111", "CSE 2213", "CSE 1112", "ENG 1011"]);
  assert.equal(say((await save("271", ["CSE 1111", "CSE 2213"], press(strip, "Remove it"))).strip), "CSE 1112 removed.");
  assert.deepEqual(state.draftCourses.order, ["CSE 1111", "CSE 2213", "ENG 1011"]);
  const other = await save("272", ["CSE 1112"]);
  assert.equal(other.strip.text, "This replaces your Spring 2027 plan with Summer 2027.");
  await save("272", ["CSE 1112"], press(other.strip, "Replace"));
  assert.deepEqual(state.draftCourses.order, ["CSE 1112"]);
});

const attempt = (term, code, grade, status = "") => ({ term, code, title: "", credits: 3, grade, status });

test("results set a program that is not chosen yet, and ask about another one once", async () => {
  const { send, state } = testService({}, { now: () => NOW });
  const save = (attempts, answer, program = "BSCSE") => send({ type: "SAVE_PAGE", capture: { kind: "results", program, batch: "243", degreeCredits: 138, attempts }, answer });
  const passed = [attempt("243", "CSE 1111", "A"), attempt("251", "CSE 1112", "B")];
  const first = await save(passed);
  assert.equal(say(first.strip), "2 courses saved in Results. Your program is set to B.Sc. in CSE.");
  assert.equal(state.studentProfile.program, "BSCSE-current");
  await send({ type: "UNDO_SAVE", id: first.undo });
  assert.deepEqual([state.studentProfile, state.academicRecord], [undefined, undefined], "Undo brings both back");

  state.studentProfile = { program: "BBA-231", batch: "", major: "" };
  const asked = await save(passed);
  assert.match(say(asked.strip), /UCAM says your program is B\.Sc\. in CSE, but you chose BBA\.$/);
  assert.deepEqual([state.studentProfile.program, state.academicRecord.attempts.length], ["BBA-231", 2]);
  assert.match((await save(passed)).strip.text, /^Nothing changed/, "not asked again");
  await save(passed, press(asked.strip, "Change it"));
  assert.equal(state.studentProfile.program, "BSCSE-current");
});

test("results ask before a saved course is lost, and no strip names a grade", async () => {
  const { send, state } = testService({ studentProfile: { program: "BSCSE-current", batch: "243", major: "" } }, { now: () => NOW });
  const save = (attempts, answer) => send({ type: "SAVE_PAGE", capture: { kind: "results", program: "BSCSE", batch: "243", attempts }, answer });
  const all = [attempt("243", "CSE 1111", "F"), attempt("251", "CSE 1112", "B")];
  await save(all);
  const { strip } = await save([all[1]]);
  assert.equal(strip.text, "CSE 1111 is not in these results. Saving removes it from your results.");
  assert.equal(state.academicRecord.attempts.length, 2);
  assert.equal((await save([all[1]], press(strip, "Save anyway"))).saved, true);
  assert.equal(say((await save([attempt("251", "CSE 1112", "A")])).strip), "Results updated.", "a corrected grade is saved without naming it");
  assert.equal(state.academicRecord.attempts[0].grade, "A");
});

test("the first strip offers to save, or says what is saved", () => {
  const now = new Date(NOW);
  const text = (page, saved) => { const strip = startStrip(page, saved, now); return [strip.kind, strip.text, ...labels(strip)]; };
  assert.deepEqual(text("classes", cleanRecords(null)), ["start", "Import these classes into", "Import classes"]);
  assert.deepEqual(text("classes", keep("263", one)), ["saved", "Your Fall 2026 classes are available on this device. Last update 21 Dec.", "Update"]);
  assert.deepEqual(text("classes", cleanRecords({ order: ["CSE 1111"], courses: {} }))[0], "start", "added by hand");
  assert.deepEqual(text("plan", cleanPlan({ term: "271", order: ["CSE 1111"], courses: { "CSE 1111": { taken: true } } })), ["saved", "Your Spring 2027 plan is available in My plan.", "Update"]);
  assert.deepEqual(text("results", cleanAcademicRecord(null))[2], "Import results");
  const exam = date => cleanExams({ kind: "final", savedAt: NOW, exams: [{ code: "CSE 1111", date, start: 540, end: 660 }] });
  assert.deepEqual(text("exams", exam("2027-01-25")), ["saved", "Your final exams are available on this device. Last update 22 Dec.", "Update"]);
  assert.deepEqual(text("exams", exam("2026-12-01"))[0], "start", "they are over");
});
