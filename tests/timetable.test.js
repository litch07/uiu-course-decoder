import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord } from "../src/shared/course-records.js";
import { pageClass, roomOn } from "../src/shared/page-class.js";
import { addDays, weekdayOf } from "../src/shared/time.js";
import { classesOn, nextClass, nextClassLabel } from "../src/shared/timetable.js";

const networks = cleanRecord({ section: "E", meetings: [
  { day: "Sat", start: 831, end: 910, room: "328" }, { day: "Tue", start: 831, end: 910, room: "330" }
] });
const calculus = cleanRecord({ section: "B", meetings: [{ day: "Sat", start: 591, end: 670, room: "" }] });
const courses = { "CSE 3711": networks, "MATH 1151": calculus };
/** 19 December 2026 is a Saturday. */
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute);

test("dates: weekdays and days ahead, across months and years", () => {
  assert.equal(weekdayOf("2026-12-19"), "Sat");
  assert.equal(weekdayOf("2027-01-01"), "Fri");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("timetable: classes of a day in time order", () => {
  assert.deepEqual(classesOn(courses, "2026-12-19").map(item => item.code), ["MATH 1151", "CSE 3711"]);
  assert.deepEqual(classesOn(courses, "2026-12-22"), [{ code: "CSE 3711", section: "E", start: 831, end: 910, room: "330", online: false }]);
  assert.deepEqual(classesOn(courses, "2026-12-20"), []);
});

test("timetable: the next class stays until it ends, then moves on", () => {
  const label = now => nextClassLabel(nextClass(courses, now));
  assert.equal(label(at(19, 8)), "Today, 9:51 AM");
  assert.equal(label(at(19, 15, 9)), "Today, 1:51 PM · Room 328");
  assert.equal(label(at(19, 15, 10)), "Tue, 1:51 PM · Room 330");
  assert.equal(label(at(21, 20)), "Tomorrow, 1:51 PM · Room 330");
  assert.equal(nextClass({ "MATH 1151": calculus }, at(19, 23)).days, 7);
  assert.equal(nextClass({ "CSE 4000B": cleanRecord({ section: "J" }) }, at(19, 8)), null);
});

test("pages: section, class times, next class and the short table text", () => {
  const info = pageClass(networks, "", at(21, 20));
  assert.deepEqual(info.classes, [{ when: "Sat · 1:51 – 3:10 PM", room: "328" }, { when: "Tue · 1:51 – 3:10 PM", room: "330" }]);
  assert.deepEqual([info.section, info.next, info.soon, info.chip], ["E", "Tomorrow, 1:51 PM · Room 330", true, "E · 330"]);
  assert.equal(pageClass(networks, "E", at(21, 20)).chip, "Room 330");
  assert.equal(pageClass(networks, "", at(16, 8)).soon, false);
});

test("pages: another section shows no room, and an unknown room is left out of the short text", () => {
  const other = pageClass(networks, "A", at(19, 8));
  assert.deepEqual(other, { section: "A", yourSection: "E", classes: [], next: "", soon: false, chip: "", exam: "" });
  assert.equal(pageClass(calculus, "", at(19, 8)).chip, "B");
  assert.equal(pageClass(calculus, "B", at(19, 8)).chip, "");
  assert.deepEqual(pageClass(undefined, "A"), { section: "A", yourSection: "", classes: [], next: "", soon: false, chip: "", exam: "" });
  assert.equal(pageClass(undefined, ""), null);
  assert.equal(pageClass(cleanRecord({}), ""), null);
  // A room typed without class times, as v2.2.0 stored it.
  const typed = cleanRecord({ section: "C", meetings: [{ room: "604" }] });
  assert.equal(pageClass(typed, "").chip, "C · 604");
  assert.deepEqual(pageClass(typed, "").classes, [{ when: "", room: "604" }]);
});

test("pages: the room of one class on the weekly schedule", () => {
  assert.equal(roomOn(networks, "Tue", 831), "330");
  assert.equal(roomOn(networks, "Tue", 600), "330");
  assert.equal(roomOn(networks, "Mon", 831), "");
  const twice = cleanRecord({ meetings: [{ day: "Mon", start: 510, end: 590, room: "1" }, { day: "Mon", start: 600, end: 700, room: "2" }] });
  assert.equal(roomOn(twice, "Mon", 600), "2");
  assert.equal(roomOn(twice, "Mon", 900), "");
});
