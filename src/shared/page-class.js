// What UCAM and eLMS pages show about one of the student's own courses. Pure functions.
import { meetingGroups, normalizeSection, realSection, recordRooms, roomLabel } from "./course-records.js";
import { examLabel } from "./exam-records.js";
import { dateStamp, formatTimeRange } from "./time.js";
import { nextClass, nextClassLabel } from "./timetable.js";

/**
 * record: the course in My courses, or undefined
 * pageSection: the section printed on the page, or ""
 * calendar: the academic calendar, or null
 * exam: the saved exam of the course, or null
 *
 * Returns null when nothing is known, or { section, yourSection, classes, next, soon, chip, exam }:
 *   section      the section on the page, or else the saved one
 *   yourSection  the saved section when the page shows another one. No rooms are given then.
 *   classes      [{ when: "Sat, Tue · 1:51 – 3:10 PM", room: "328" }], one for each class time
 *   next         "Today, 1:51 PM · Room 328", or ""
 *   soon         the next class is today or tomorrow
 *   chip         "E · 328" for table cells: the room of the next class, and the section when the page doesn't print it
 *   exam         "Mid-term on Wed, 9 Dec, 2:30 – 4:30 PM · Exam room 309" until the exam day is over, or ""
 */
export function pageClass(record, pageSection = "", now = new Date(), calendar = null, exam = null) {
  const saved = realSection(record) || exam?.section || "";
  const result = { section: pageSection || saved, yourSection: "", classes: [], next: "", soon: false, chip: "", exam: "" };
  if (pageSection && saved && pageSection !== saved) return { ...result, yourSection: saved };

  if (exam && exam.date >= dateStamp(now)) result.exam = examLabel(exam);
  if (!record) return pageSection || result.exam ? result : null;
  if (!result.section && !record.meetings.length && !result.exam) return null;

  const next = nextClass({ course: record }, now, calendar);
  // Without class times there is no next class, so every known room is listed.
  const room = next ? (next.online ? "Online" : next.room) : recordRooms(record).join(", ");
  return {
    ...result,
    classes: meetingGroups(record).map(({ days, start, end, room }) =>
      ({ when: [days.join(", "), start !== null && formatTimeRange(start, end)].filter(Boolean).join(" · "), room })),
    next: next ? nextClassLabel(next) : "",
    soon: !!next && next.days <= 1,
    chip: pageSection ? next?.online ? room : room && roomLabel(room) : [saved, room].filter(Boolean).join(" · ")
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
