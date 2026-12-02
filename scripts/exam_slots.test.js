const assert = require("node:assert/strict");
const test = require("node:test");
const {
  normalizeExamSlotTimes, isValidExamSlotRange, formatExamSlotRange, examSlotRangesOverlap,
} = require("../course-data.js");

test("uses the default exam ranges when settings are missing or invalid", () => {
  const times = normalizeExamSlotTimes({
    T1: { start: "08:30", end: "10:30" },
    T2: { start: "13:30", end: "11:30" },
    T4: { start: "17:00", end: "18:00" },
  });
  assert.deepEqual(times, {
    T1: { start: "08:30", end: "10:30" },
    T2: { start: "11:30", end: "13:30" },
    T3: { start: "14:00", end: "16:00" },
  });
  assert.equal(formatExamSlotRange(times.T3), "02:00 PM – 04:00 PM");
  assert.equal(formatExamSlotRange(times.T2), "11:30 AM – 01:30 PM");
});

test("requires valid, forward ranges and distinguishes overlap from adjacent slots", () => {
  const first = { start: "09:00", end: "11:00" };
  assert.equal(isValidExamSlotRange(first), true);
  assert.equal(isValidExamSlotRange({ start: "24:01", end: "23:50" }), false);
  assert.equal(isValidExamSlotRange({ start: "09:00", end: "09:00" }), false);
  assert.equal(isValidExamSlotRange({ start: "09:00" }), false);
  assert.equal(examSlotRangesOverlap(first, { start: "10:45", end: "12:00" }), true);
  assert.equal(examSlotRangesOverlap(first, { start: "11:00", end: "13:00" }), false);
  assert.equal(examSlotRangesOverlap(first, undefined), false);
});
