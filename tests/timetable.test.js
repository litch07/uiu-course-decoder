import assert from "node:assert/strict";
import test from "node:test";
import { cleanRecord } from "../src/shared/course-records.js";
import { pageClass, roomOn } from "../src/shared/page-class.js";
import { addDays, weekdayOf } from "../src/shared/time.js";
import { classesOn, nextClass, nextClassTime, placeLabel } from "../src/shared/timetable.js";

const networks = cleanRecord({ section: "E", meetings: [
  { day: "Sat", start: 831, end: 910, room: "328" }, { day: "Tue", start: 831, end: 910, room: "330" }
] });
const calculus = cleanRecord({ section: "B", meetings: [{ day: "Sat", start: 591, end: 670, room: "" }] });
const courses = { "CSE 3711": networks, "MATH 1151": calculus };
const label = item => [nextClassTime(item), placeLabel(item)].filter(Boolean).join(" · ");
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
  const next = now => label(nextClass(courses, now));
  assert.equal(next(at(19, 8)), "Today, 9:51 AM");
  assert.equal(next(at(19, 15, 9)), "Today, 1:51 PM · Room 328");
  assert.equal(next(at(19, 15, 10)), "Tue, 1:51 PM · Room 330");
  assert.equal(next(at(21, 20)), "Tomorrow, 1:51 PM · Room 330");
  assert.equal(nextClass({ "MATH 1151": calculus }, at(19, 23)).days, 7);
  assert.equal(nextClass({ "CSE 4000B": cleanRecord({ section: "J" }) }, at(19, 8)), null);
});

test("pages: section, class times and the next class with its room", () => {
  const info = pageClass(networks, "", at(21, 20));
  assert.deepEqual(info.classes, [{ when: "Sat · 1:51 – 3:10 PM", room: "328" }, { when: "Tue · 1:51 – 3:10 PM", room: "330" }]);
  assert.deepEqual([info.section, info.next], ["E", { when: "Tomorrow, 1:51 PM", room: "330", online: false }]);
});

test("pages: another section shows no room, and nothing is made up for an unknown one", () => {
  const nothing = { yourSection: "", classes: [], next: null, exam: null };
  assert.deepEqual(pageClass(networks, "A", at(19, 8)), { ...nothing, section: "A", yourSection: "E" });
  assert.equal(pageClass(calculus, "", at(19, 8)).next.room, "");
  assert.deepEqual(pageClass(undefined, "A"), { ...nothing, section: "A" });
  assert.equal(pageClass(undefined, ""), null);
  assert.equal(pageClass(cleanRecord({}), ""), null);
  // A room typed without class times, as v2.2.0 stored it.
  const typed = pageClass(cleanRecord({ section: "C", meetings: [{ room: "604" }] }), "");
  assert.deepEqual([typed.next, typed.classes], [null, [{ when: "", room: "604" }]]);
});

test("pages: the room of one class on the weekly schedule", () => {
  assert.equal(roomOn(networks, "Tue", 831), "330");
  assert.equal(roomOn(networks, "Tue", 600), "330");
  assert.equal(roomOn(networks, "Mon", 831), "");
  const twice = cleanRecord({ meetings: [{ day: "Mon", start: 510, end: 590, room: "1" }, { day: "Mon", start: 600, end: 700, room: "2" }] });
  assert.equal(roomOn(twice, "Mon", 600), "2");
  assert.equal(roomOn(twice, "Mon", 900), "");
});
