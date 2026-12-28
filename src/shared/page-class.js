// What UCAM and eLMS pages show about one of the student's own courses. Pure functions.
import { meetingGroups, normalizeSection, realSection } from "./course-records.js";
import { dateStamp, formatTimeRange } from "./time.js";
import { nextClass, nextClassTime } from "./timetable.js";

/**
 * record: the course in My courses, or undefined
 * pageSection: the section printed on the page, or ""
 * calendar: the academic calendar, or null
 * exam: the saved exam of the course, or null
 *
 * Returns null when nothing is known, or { section, yourSection, classes, next, exam }:
 *   section      the section on the page, or else the saved one
 *   yourSection  the saved section when the page shows another one. No rooms are given then.
 *   classes      [{ when: "Sat, Tue · 1:51 – 3:10 PM", room: "328" }], one for each class time
 *   next         { when: "Today, 1:51 PM", room: "328", online }, or null
 *   exam         the saved exam until its day is over, or null
 */
export function pageClass(record, pageSection = "", now = new Date(), calendar = null, exam = null) {
  const saved = realSection(record) || exam?.section || "";
  const result = { section: pageSection || saved, yourSection: "", classes: [], next: null, exam: null };
  if (pageSection && saved && pageSection !== saved) return { ...result, yourSection: saved };

  if (exam && exam.date >= dateStamp(now)) result.exam = exam;
  if (!record) return pageSection || result.exam ? result : null;
  if (!result.section && !record.meetings.length && !result.exam) return null;

  const next = nextClass({ course: record }, now, calendar);
  return {
    ...result,
    classes: meetingGroups(record).map(({ days, start, end, room }) =>
      ({ when: [days.join(", "), start !== null && formatTimeRange(start, end)].filter(Boolean).join(" · "), room })),
    next: next && { when: nextClassTime(next), room: next.room, online: !!next.online }
  };
}

/**
 * Whether the text of a page's section column names the student's section: true, false, or null when it can't be told
 * ("A to F", or no section on either side). The column of an exam routine can list several sections: "A, B, E".
 */
export function namesSection(text, section) {
  const names = String(text ?? "").toUpperCase().match(/[A-Z0-9]+/g);
  if (!names || !section) return null;
  if (names.includes(section)) return true;
  return names.every(name => normalizeSection(name)) && !/[-–]|\bTO\b|\bALL\b/i.test(text) ? false : null;
}

/** The room of one class on UCAM's weekly schedule, or "". `start` picks the class when a day has more than one. */
export function roomOn(record, day, start) {
  const meetings = (record?.meetings || []).filter(meeting => meeting.day === day);
  return (meetings.find(meeting => meeting.start === start) ?? (meetings.length === 1 ? meetings[0] : null))?.room || "";
}
