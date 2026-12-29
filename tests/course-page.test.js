import assert from "node:assert/strict";
import test from "node:test";
import { classTimes, examInfo, facultyText, mapSteps, mapSummary, needs, nextCourses, placeLine, resultRows, sectionText, standing } from "../src/shared/course-page.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { sameDayText } from "../src/shared/plan.js";
import { joined, plural } from "../src/shared/words.js";

const at = (day, start, end, room = "") => ({ day, start, end, room });

test("lists and counts read as a sentence", () => {
  assert.deepEqual([[], ["A"], ["A", "B"], ["A", "B", "C"]].map(joined), ["", "A", "A and B", "A, B and C"]);
  assert.deepEqual([plural(1, "course"), plural(0, "course"), plural(2, "class", "classes")], ["1 course", "0 courses", "2 classes"]);
});

test("the line under the course name says where the course belongs", () => {
  assert.equal(placeLine(3, "Trimester 5", "B.Sc. in CSE"), "3 credits, trimester 5 of B.Sc. in CSE");
  assert.equal(placeLine(1, "Electives", "B.Sc. in CSE"), "1 credit, B.Sc. in CSE: Electives");
  assert.equal(placeLine(null), "Credits not listed");
});

test("class times with the same time and room are one line, and a missing room is found", () => {
  const record = cleanRecord({ section: "B", faculty: "ABC", meetings: [at("Sat", 510, 590, "305"), at("Tue", 510, 590, "305"), at("Sun", 600, 680)] });
  assert.deepEqual(classTimes(record), [
    { when: "Sat and Tue, 8:30 AM to 9:50 AM", room: "Room 305", missing: -1 }, { when: "Sun, 10:00 AM to 11:20 AM", room: "", missing: 1 }], "the record keeps its meetings in the order of the week");
  assert.deepEqual([sectionText(record), facultyText(record)], ["Section B", "Faculty ABC"]);
  assert.deepEqual([classTimes(cleanRecord({})), sectionText(cleanRecord({})), facultyText(cleanRecord({}))], [[], "", ""]);
});

test("the course page says what a course is to the student and what can be done with it", () => {
  const passed = { state: "done", attempts: [{ term: "252", grade: "A", status: "" }] };
  const running = { state: "running", attempts: [{ term: "263", grade: "", status: "running" }] };
  assert.deepEqual(standing({}), { lines: [], add: "main", mark: true });
  assert.deepEqual(standing({ planned: true, planTerm: "271" }), { lines: [{ kind: "plan", text: "In my plan for Spring 2027" }], add: "", mark: false });
  assert.deepEqual(standing({ own: passed }), { lines: [{ kind: "result", text: "You have completed this course." }], add: "second", mark: false });
  assert.deepEqual(standing({ mine: true, own: running }).lines, [], "the class says it already");
  assert.equal(standing({ own: running }).lines[0].text, "Running in Fall 2026");
  assert.equal(standing({ own: { state: "failed", attempts: [{ term: "262", grade: "F", status: "" }] } }).lines[0].text, "Failed in Summer 2026");
  assert.deepEqual(standing({ own: { state: "done", marked: true, attempts: [] } }).lines, [{ kind: "marked", text: "Marked as completed by you" }]);
  assert.deepEqual(resultRows(passed), [{ term: "Summer 2025", result: "A" }]);
  assert.deepEqual([resultRows(running)[0].result, resultRows()], ["Running", []]);
});

test("the saved exam is shown until its day is over, then the usual day", () => {
  const course = { name: "One", examDay: "Day 4", examSlot: "T2" };
  const exam = { code: "A 1", kind: "final", date: "2027-01-25", start: 540, end: 660, room: "402", rooms: [] };
  assert.deepEqual(examInfo(course, exam, "2027-01-25"),
    { title: "Mon, 25 Jan, 9:00 AM to 11:00 AM", text: "Final exam", room: "Room 402", rooms: [], saved: true });
  const over = examInfo(course, exam, "2027-01-26");
  assert.deepEqual([over.title, over.text, over.room, over.saved], ["Day 4, Slot T2", "Tentative exam day. Final was on Mon, 25 Jan.", "", true]);
  assert.deepEqual(examInfo(course, { ...exam, room: "", rooms: ["1 to 40: Room 401"] }, "2027-01-01").rooms, ["1 to 40: Room 401"]);
  assert.equal(examInfo({ examDay: "In-Class" }).title, "No central exam");
  assert.equal(examInfo({}).title, "Not listed yet");
});

test("the courses to pass first have a state only when results are saved", () => {
  const course = { prerequisites: ["CSE 1111", "CSE 1112"], prerequisiteNote: "At least 85 completed credits" };
  assert.deepEqual(needs(course).rows, [{ code: "CSE 1111", state: "" }, { code: "CSE 1112", state: "" }]);
  assert.deepEqual(needs(course, { "CSE 1111": { state: "done" } }, 40),
    { rows: [{ code: "CSE 1111", state: "Completed" }, { code: "CSE 1112", state: "Not completed" }], notes: ["At least 85 completed credits. You have 40."] });
  assert.deepEqual(needs({ prerequisites: ["None"] }).notes, ["No prerequisites."]);
  assert.match(needs({}).notes[0], /Check with your department/);
  assert.deepEqual(nextCourses(["A 1", "A 2", "A 3", "A 4"], new Set(["A 4"])), ["A 4", "A 1", "A 2", "A 3"]);
});

test("the prerequisite map goes in steps and marks an earlier course that is needed directly too", () => {
  const needed = { "A 2": ["A 1"], "A 3": ["A 2"] };
  const steps = mapSteps([{ codes: ["A 1"] }, { codes: ["A 2"] }, { codes: ["A 3"] }], ["A 1", "A 3"], code => needed[code] ?? []);
  assert.deepEqual(steps.map(step => [step.title, step.rows[0].note]), [["Step 1", "Also a direct prerequisite"], ["Step 2", "Requires A 1"], ["Step 3", "Requires A 2"]]);
  assert.equal(mapSteps([{ codes: ["A 1"] }], ["A 1"], () => [])[0].title, "", "one step has no number");
  assert.equal(mapSteps([{ codes: ["A 1", "A 2"], unresolved: true }], [], () => [])[0].title, "Circular prerequisites");
  assert.equal(mapSummary(1, 0, 0), "1 prerequisite. Not a prerequisite for any other course.");
  assert.equal(mapSummary(4, 3, 1), "4 prerequisites. Required for 3 courses. 1 prerequisite not completed.");
});

test("a course on the same usual exam day is named after adding", () => {
  assert.equal(sameDayText(null), "");
  assert.match(sameDayText({ day: "Day 5", slot: "T3", others: ["A 2", "A 3"], conflicts: [] }), /A 2 and A 3.*Day 5|Day 5.*A 2 and A 3/);
});
