import assert from "node:assert/strict";
import test from "node:test";
import { checkCalendar } from "../src/shared/academic-calendar.js";
import { weeksAhead } from "../src/shared/trimester-figures.js";

const calendar = checkCalendar({ schema: 1, term: "263", audience: "ug", source: "", events: [
  { from: "2026-10-27", kind: "classes-begin", title: "Classes Begin" },
  { from: "2026-12-23", kind: "deadline", title: "Last Day of Course Withdrawal" },
  { from: "2026-12-25", kind: "holiday", title: "Holiday: Christmas Day" },
  { from: "2026-12-31", kind: "makeup", title: "Regular Saturday Class (online)", runs: "Sat", online: true },
  { from: "2027-01-21", to: "2027-01-24", kind: "suspended", title: "Classes will remain suspended" },
  { from: "2027-01-25", to: "2027-02-01", kind: "final", title: "Final Exam" }
] });
/** 22 December 2026 is a Tuesday. */
const at = (day, hour = 9, month = 12) => new Date(month === 12 ? 2026 : 2027, month - 1, day, hour);

test("the next weeks start on Saturday and end with the calendar", () => {
  const weeks = weeksAhead(calendar, at(22));
  assert.equal(weeks.length, 6);
  assert.deepEqual([weeks[0][0].date, weeks[0][0].past, weeks[0][3].today], ["2026-12-19", true, true]);
  assert.deepEqual(weeks[0].slice(4).map(({ text, kind }) => [text, kind]), [["Last Day of Course Withdrawal", "date"], ["", ""], ["Christmas Day", "off"]]);
  assert.deepEqual([weeks[1][5].text, weeks[1][5].kind], ["Saturday's classes, online", "makeup"]);
  assert.deepEqual(weeks[5].map(({ kind }) => kind), ["off", "off", "exam", "exam", "exam", "exam", "exam"]);
  assert.equal(weeksAhead(calendar, at(26, 9, 1)).length, 2, "nothing is known after the last date");
  assert.deepEqual(weeksAhead(null), []);
});
