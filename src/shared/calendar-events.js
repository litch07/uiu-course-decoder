// What goes into a calendar file: classes, exams and academic dates as events for ics.js. Pure functions.
import { calendarMissing, isFullCalendar } from "./academic-calendar.js";
import { roomLabel } from "./course-records.js";
import { examKindName, examProgress, examsTitle } from "./exam-records.js";
import { termName } from "./term.js";
import { addDays, dateStamp } from "./time.js";
import { classesOn, hasClassTimes } from "./timetable.js";
import { plural } from "./words.js";

const HOUR = 60;
const DAY = 24 * HOUR;
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** An all-day event starts at midnight, so this is 9 AM on a day before it. */
const morningBefore = days => days * DAY - 9 * HOUR;
/** Dates students act on or plan around. Grade submission is for teachers. */
const DATE_KINDS = ["registration", "classes-begin", "makeup", "holiday", "suspended", "midterm", "final", "deadline", "next-term"];
const DATE_REMINDERS = { midterm: [morningBefore(15), morningBefore(7)], final: [morningBefore(15), morningBefore(7)], deadline: [morningBefore(1)] };

/** Adds "-2", "-3" to ids that repeat. */
function uniqueIds(events) {
  const seen = new Map();
  return events.map(event => {
    const count = (seen.get(event.id) ?? 0) + 1;
    seen.set(event.id, count);
    return count > 1 ? { ...event, id: `${event.id}-${count}` } : event;
  });
}

/** One event for each class from `from` to the end of the trimester, with holidays left out and make-up days moved. */
export function classEvents(courses, calendar, nameOf, from = dateStamp()) {
  if (!calendar) return [];
  const begin = calendar.events.find(event => event.kind === "classes-begin").from;
  const last = calendar.events.find(event => event.kind === "final").from;
  const events = [];
  for (let date = from > begin ? from : begin; date < last; date = addDays(date, 1)) {
    for (const { code, section, start, end, room, online } of classesOn(courses, date, calendar)) {
      events.push({
        id: `class-${calendar.term}-${slug(code)}-${date}`, title: [code, nameOf(code)].filter(Boolean).join(" "),
        date, start, end, place: online ? "Online" : room && roomLabel(room), note: [section && "Section " + section, online && "Online class, not on campus"].filter(Boolean).join(". ")
      });
    }
  }
  return uniqueIds(events);
}

/** Exams saved from, or shown on, UIU's exam site. */
export function examEvents(records, nameOf = () => "", from = "") {
  const kind = examKindName(records);
  return uniqueIds(records.exams.filter(({ date }) => date >= from).map(({ code, section, title, date, start, end, room, rooms }) => {
    const name = nameOf(code) || title;
    const details = [name && code, section && "sec " + section].filter(Boolean).join(", ");
    return {
      id: `exam-${records.term}-${records.kind}-${slug(code)}`, title: `${kind}: ${name || code}${details && ` (${details})`}`,
      date, start, end, place: room && roomLabel(room),
      note: rooms.length ? "Find your room by your student ID: " + rooms.join("; ") : "", remind: [DAY, 2 * HOUR]
    };
  }));
}

/** Installments, drop and withdrawal deadlines, holidays, make-up days and exam weeks that are not over. */
export const dateEvents = (calendar, from = dateStamp()) => uniqueIds((calendar?.events ?? [])
  .filter(event => DATE_KINDS.includes(event.kind)).map(({ kind, title, from: date, to, note }) =>
    ({ id: `date-${calendar.term}-${kind}-${slug(title).slice(0, 60)}`, title, date, until: to, note, remind: DATE_REMINDERS[kind] })))
  .filter(event => (event.until ?? event.date) >= from);

/** "4 exams, 3 with your room" */
function examCount(events) {
  const rooms = events.filter(({ place }) => place).length;
  const which = !rooms ? ", without rooms" : events.length === 1 ? " with your room" : rooms === events.length ? ", all with your room" : `, ${rooms} with your room`;
  return plural(events.length, "exam") + which;
}

/**
 * The three parts a student can choose: [{ name, title, about, events }]. about says what is in it, or why it is empty.
 * data: { courses, exams, calendar }, program: the student's program, nameOf: code -> course name
 */
export function calendarParts({ courses, exams, calendar }, program, nameOf, now = new Date()) {
  const today = dateStamp(now);
  // Without holidays and exam weeks the file would hold classes that do not take place.
  const full = isFullCalendar(calendar) ? calendar : null;
  const missing = full ? "" : calendarMissing(calendar, program, today);
  const classes = classEvents(courses, full, nameOf, today);
  const sittings = examEvents(exams, nameOf, today);
  const dates = dateEvents(full, today);
  return [
    { name: "classes", title: "Classes", events: classes, about: !hasClassTimes(courses) ? "Save your classes first."
      : missing || (classes.length ? `${plural(classes.length, "class", "classes")}, without the holidays` : "No classes are left this trimester.") },
    { name: "exams", title: examsTitle(exams), events: sittings, about: sittings.length ? `${examCount(sittings)}. Reminders 1 day and 2 hours before.`
      : exams.exams.length ? examProgress(exams, now).text + "." : "Save your exams from the exam site first." },
    { name: "dates", title: "Holidays and deadlines", events: dates, about: missing
      || (dates.length ? `${plural(dates.length, "date")}, with reminders before deadlines` : "No dates are left this trimester.") }
  ];
}

const fileName = (...parts) => ["uiu", ...parts].filter(Boolean).join("-") + ".ics";
/** "uiu-events-fall-2026.ics", the file of Add to calendar */
export const calendarFileName = term => fileName("events", slug(termName(term)));
/** "uiu-exams-midterm-fall-2026.ics", the file from the exam site. kind: "midterm", "final" or "" */
export const examFileName = (term, kind = "") => fileName("exams", kind, slug(termName(term)));
