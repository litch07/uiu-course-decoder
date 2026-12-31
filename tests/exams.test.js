import assert from "node:assert/strict";
import test from "node:test";
import { cleanExams, daysLeft, examDays, examLabel, examOf, examProgress, examsTitle, examText, examTotal, nextExam, withoutExams } from "../src/shared/exam-records.js";
import { examColumns, longId, parseExam, parseNotice, pickRoom } from "../src/shared/examcon.js";
import { KEYS, MESSAGES } from "../src/shared/storage.js";
import { fixture, testService } from "./helpers.js";

const page = fixture("examcon.html");
const strip = html => html.replace(/<[^>]+>/g, "").trim();
const cells = row => [...row.matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map(match => match[1]);
const [header, ...rows] = [...page.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(match => cells(match[1]));
const notice = parseNotice(strip(page.match(/<p>.*<\/p>/)[0]));
const columns = examColumns(header.map(strip));

function readPage(options) {
  const exams = rows.map(row => parseExam({
    ...Object.fromEntries(Object.entries(columns).map(([name, column]) => [name, strip(row[column])])),
    room: row[columns.room].split("<br>").map(strip)
  }, options));
  return cleanExams({ term: notice.term, kind: notice.kind, exams });
}

test("examcon: reads the notice line", () => {
  assert.deepEqual(notice, { kind: "midterm", id: "0119990042", term: "263" });
  assert.equal(parseNotice("The Final Exam schedule of Test (Student) (011998042) for the Spring 2027").id, "011998042");
  assert.equal(parseNotice("The Final Exam schedule of Test (Student) (011998042) for the Spring 2027").kind, "final");
  assert.equal(parseNotice("Exam schedule"), null);
});

test("examcon: only a table with every column is an exam routine", () => {
  assert.deepEqual(columns, { codes: 1, section: 2, title: 3, date: 4, time: 5, room: 6 });
  assert.equal(examColumns(["C. Code", "Section", "Course Title", "Exam Date", "Time"]), null);
});

test("examcon: picks the student's room, or lists every room when none fits", () => {
  const { exams } = readPage({ id: notice.id, mine: ["MATH 1151"] });
  assert.deepEqual(exams.map(({ code, date, start, end, room }) => [code, date, start, end, room]), [
    ["CSE 1111", "2026-12-05", 540, 660, "402"],
    ["PHY 1101", "2026-12-09", 690, 810, ""],
    ["MATH 1151", "2026-12-09", 870, 990, "302"]
  ]);
  assert.deepEqual(exams[1].rooms, ["501 (0119990100-0119990140)", "502 (0119990141-0119990180)"]);
  assert.deepEqual(exams[2].aliases, ["MATH 151", "MATH 183"]);
  assert.ok(readPage({}).exams.every(({ room, rooms }) => !room && rooms.length === 2), "without an ID every room is listed");
});

test("examcon: older IDs with 9 digits compare with newer ones", () => {
  assert.equal(longId("011182034"), "0111820034");
  assert.deepEqual(pickRoom(["301 (011182001-0111820050)", "302 (0111820051-0112330010)"], "011182034"), { room: "301", rooms: [] });
  assert.deepEqual(pickRoom(["Lab 2"], ""), { room: "Lab 2", rooms: [] });
  const overlapping = ["301 (0119990001-0119990050)", "302 (0119990040-0119990090)"];
  assert.deepEqual(pickRoom(overlapping, "0119990042"), { room: "", rooms: overlapping }, "two rooms fit, so both are shown");
  assert.deepEqual(pickRoom(["301 (0119990001-0119990050)"], "0119990099"), { room: "", rooms: ["301 (0119990001-0119990050)"] });
});

test("examcon: names a shared exam by the student's own course, then by the catalog", () => {
  const exam = { codes: "CSE 323/CSE 3711/EEE 4413", section: "A", title: "Computer Networks", date: "2026-12-05", time: "09:00 AM - 11:00 AM", room: ["401"] };
  assert.equal(parseExam(exam, { mine: ["EEE 4413"], catalog: { "CSE 3711": {} } }).code, "EEE 4413");
  assert.equal(parseExam(exam, { catalog: { "CSE 3711": {} } }).code, "CSE 3711");
  assert.equal(parseExam(exam).code, "CSE 323");
  assert.equal(parseExam({ ...exam, codes: "cse323 / CSE3711" }, { mine: ["CSE 3711"] }).code, "CSE 3711", "codes without a space match too");
});

test("saved exams hold no name or student ID", async () => {
  const { service, state } = testService({});
  const records = { ...readPage({ id: notice.id }), id: notice.id, name: "Test Student" };
  assert.equal((await service.handle({ type: MESSAGES.savePage, capture: { kind: "exams", records } })).ok, true);
  const saved = JSON.stringify(state[KEYS.examRecords]);
  assert.ok(!saved.includes("0119990042") && !saved.includes("Test Student"));
  assert.equal((await service.handle({ type: MESSAGES.savePage, capture: { kind: "exams", records: { exams: [{ code: "x" }] } } })).ok, false);
  assert.equal(JSON.stringify(state[KEYS.examRecords]), saved, "a page without exams changes nothing");
});

const ahead = () => new Date(2026, 11, 4, 9).getTime();
const saver = (saved, now = ahead) => {
  const { send, state } = testService({ [KEYS.examRecords]: saved }, { now });
  return { state, codes: () => state[KEYS.examRecords].exams.map(exam => exam.code),
    save: (records, answer) => send({ type: MESSAGES.savePage, capture: { kind: "exams", records, skipped: 0 }, answer }) };
};
const labels = ({ strip }) => strip.buttons.map(({ label }) => label);
/** What a press on this button sends. */
const pressed = ({ strip }, label) => {
  const { answer, asks } = strip.buttons.find(button => button.label === label).act;
  return { choice: answer, asks };
};

test("saving again asks before an exam that is still to come is lost", async () => {
  const all = readPage({ id: notice.id });
  const fewer = { ...all, exams: all.exams.slice(1) };
  const { save, codes } = saver(all);
  const question = await save(fewer);
  assert.equal(question.strip.text, "CSE 1111 on Sat, 5 Dec is not in this list.");
  assert.deepEqual([question.saved, labels(question), codes()], [undefined, ["Remove it", "Keep it"], ["CSE 1111", "PHY 1101", "MATH 1151"]], "nothing is saved before the answer");
  const kept = await save(fewer, pressed(question, "Keep it"));
  assert.deepEqual([kept.strip.title, kept.strip.text], ["2 midterm exams saved.", "Also kept: CSE 1111."]);
  assert.deepEqual(codes(), ["CSE 1111", "PHY 1101", "MATH 1151"]);
  assert.equal((await save({ ...all, exams: [all.exams[1]] }, pressed(question, "Remove it"))).strip.kind, "ask", "an answer to another question");
  assert.equal((await save(fewer, pressed(question, "Remove it"))).saved, true);
  assert.deepEqual(codes(), ["PHY 1101", "MATH 1151"]);
});

test("saving again does not ask when nothing is lost", async () => {
  const all = readPage({ id: notice.id });
  const known = saver({ ...all, exams: all.exams.map(exam => ({ ...exam, room: "", rooms: [] })) });
  assert.match((await known.save(all)).strip.text, /^3 exams updated\./, "a room that was not known yet");
  const renamed = { ...all, exams: all.exams.map(exam => exam.code === "MATH 1151" ? { ...exam, code: "MATH 183", aliases: [] } : exam) };
  assert.equal((await saver(all).save(renamed)).saved, true, "the same exam under another of its codes");
  const later = saver(all, () => new Date(2026, 11, 6, 9).getTime());
  assert.equal((await later.save({ ...all, exams: all.exams.slice(1) })).saved, true, "an exam that is over may go");
  assert.equal((await saver({ ...all, kind: "" }).save(all)).saved, true);
  assert.equal((await saver({ ...all, savedAt: ahead() }).save(all)).strip.text, "Nothing changed since 4 Dec.");
});

test("finished midterm exams are kept beside the final exams of the same trimester", async () => {
  const midterms = readPage({ id: notice.id });
  const finals = { ...midterms, kind: "final", exams: midterms.exams.map(exam => ({ ...exam, date: "2027-01-30" })) };
  const { save, state } = saver(midterms, () => new Date(2027, 0, 10).getTime());
  const codes = list => list?.map(({ code }) => code);
  await save(finals);
  assert.deepEqual(codes(state[KEYS.examRecords].midterms), ["CSE 1111", "PHY 1101", "MATH 1151"]);
  const rooms = { ...finals, exams: finals.exams.map(exam => ({ ...exam, room: "999" })) };
  await save(rooms, pressed(await save(rooms), "Save changes"));
  assert.equal(state[KEYS.examRecords].midterms.length, 3, "an update of the final exams keeps them too");
  const saved = cleanExams(state[KEYS.examRecords]);
  assert.equal(examTotal(saved), 6);
  assert.deepEqual([withoutExams(saved, ["CSE 1111"])].map(left => [codes(left.exams), codes(left.midterms)]), [[["PHY 1101", "MATH 1151"], ["PHY 1101", "MATH 1151"]]]);
  const onlyMidterms = cleanExams({ ...saved, exams: [] });
  assert.deepEqual([onlyMidterms.kind, onlyMidterms.exams.length, "midterms" in onlyMidterms], ["midterm", 3, false]);
  const other = saver(midterms, () => new Date(2027, 4, 1).getTime());
  await other.save({ ...finals, term: "271", exams: finals.exams.map(exam => ({ ...exam, date: "2027-05-30" })) });
  assert.equal(other.state[KEYS.examRecords].midterms, undefined, "not those of an older trimester");
});

test("another sitting replaces exams that are over, and asks while they are still to come", async () => {
  const midterms = readPage({ id: notice.id });
  const finals = { ...midterms, kind: "final", exams: midterms.exams.map(exam => ({ ...exam, date: "2027-01-30" })) };
  const over = saver(midterms, () => new Date(2027, 0, 10).getTime());
  assert.equal((await over.save(finals)).strip.title, "3 final exams saved.");
  assert.equal(over.state[KEYS.examRecords].kind, "final");
  // The exam site still shows the old routine.
  const question = await over.save(midterms);
  assert.match(question.strip.text, /^This replaces your saved final exams, which are still to come: CSE 1111 on Sat, 30 Jan/);
  assert.deepEqual([labels(question), over.state[KEYS.examRecords].kind], [["Not now", "Replace"], "final"]);
  assert.equal((await over.save(midterms, pressed(question, "Replace"))).saved, true);
});

test("saved exams stay after the last one and say so", () => {
  const records = readPage({ id: notice.id });
  const at = (day, hour) => examProgress(records, new Date(2026, 11, day, hour));
  assert.deepEqual(at(3, 9), { over: false, text: "Next in 2 days" });
  assert.deepEqual(at(5, 10), { over: false, text: "Next today" });
  assert.deepEqual(at(5, 11), { over: false, text: "Next in 4 days · 2 of 3 left" });
  assert.deepEqual(at(9, 16), { over: false, text: "Next today · 1 of 3 left" });
  assert.deepEqual(at(24, 9), { over: true, text: "Over since Wed, 9 Dec" });
  assert.deepEqual(examProgress(cleanExams()), { over: true, text: "" });
  assert.deepEqual(examDays(records).map(({ date, exams }) => [date, exams.length]), [["2026-12-05", 1], ["2026-12-09", 2]]);
  assert.deepEqual(["2026-12-04", "2026-12-05", "2026-12-08", "2026-12-12"].map(date => daysLeft(date, "2026-12-05")), ["Over", "Today", "in 3 days", "in 7 days"]);
  assert.equal(nextExam(records, new Date(2026, 11, 5, 10, 59)).code, "CSE 1111");
  assert.deepEqual([nextExam(records, new Date(2026, 11, 5, 11)).code, nextExam(records, new Date(2026, 11, 5, 11)).days], ["PHY 1101", 4]);
  assert.equal(nextExam(records, new Date(2026, 11, 9, 17)), null);
});

test("a saved exam takes the place of the usual day and slot until its day is over", () => {
  const records = readPage({ id: notice.id });
  const exam = examOf(records, "MATH 151");
  assert.equal(examLabel(exam), "Midterm on Wed, 9 Dec, 2:30 – 4:30 PM · Exam room 302");
  assert.equal(examLabel(examOf(records, "PHY 1101")), "Midterm on Wed, 9 Dec, 11:30 AM – 1:30 PM · Exam room by student ID");
  assert.equal(examLabel({ ...exam, kind: "" }), "Wed, 9 Dec, 2:30 – 4:30 PM · Exam room 302");
  assert.equal(examText("Day 4, Slot T2", exam, "2026-12-09"), examLabel(exam));
  assert.equal(examText("Day 4, Slot T2", exam, "2026-12-10"), "Day 4, Slot T2 · Midterm was on Wed, 9 Dec");
  assert.equal(examText("", exam, "2026-12-10"), "Midterm was on Wed, 9 Dec");
  assert.equal(examText("Day 4, Slot T2", examOf(records, "CSE 9999")), "Day 4, Slot T2");
});

test("one saved exam can be removed, also by another code of the course", () => {
  const records = readPage({ id: notice.id });
  const left = withoutExams(records, ["MATH 151"]);
  assert.deepEqual([left.kind, left.term, left.exams.map(exam => exam.code)], ["midterm", "263", ["CSE 1111", "PHY 1101"]]);
  assert.equal(records.exams.length, 3);
  assert.equal(withoutExams(records, [""]).exams.length, 3);
});

test("a routine without a notice line is not called a mid-term", () => {
  const { kind } = cleanExams({});
  assert.deepEqual([kind, examsTitle({ kind }), examsTitle({ kind: "final" })], ["", "Exams", "Final exams"]);
});

test("broken saved exams are left out", () => {
  const good = { code: "CSE 1111", date: "2026-12-05", start: 540, end: 660 };
  const { exams, kind } = cleanExams({ kind: "constructor", exams: [good, null, { ...good, date: "soon" }, { ...good, start: 700 }, { ...good, code: "<b>" }] });
  assert.deepEqual([exams.length, kind], [1, ""]);
  assert.deepEqual(cleanExams("x").exams, []);
});
