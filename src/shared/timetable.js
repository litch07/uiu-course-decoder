// Classes by date, from the class times in My courses and the academic calendar. Pure functions.
// Dates are written as "2026-12-21" and times are minutes after midnight.
import { dayInfo } from "./academic-calendar.js";
import { roomLabel } from "./course-records.js";
import { addDays, dateStamp, formatDate, formatTime, WEEKDAYS, weekdayOf } from "./time.js";

/** How many days ahead to look for the next class. Exam weeks and holidays are shorter than this. */
const LOOK_AHEAD = 21;

const timedMeetings = courses => Object.entries(courses).flatMap(([code, { section, meetings }]) => meetings
  .filter(meeting => meeting.day && meeting.start !== null).map(meeting => ({ code, section, ...meeting })));

/** Courses that should have a class time and have none. Projects have none. */
export const withoutClassTime = courses => Object.keys(courses)
  .filter(code => !courses[code].group && courses[code].section !== "X" && !courses[code].meetings.some(({ day, start }) => day && start !== null));

/** "Class clash: CSE 3711 and MATH 1151 on Sat, Tue." for one of classClashes. */
export const clashText = ({ codes, days }) => `Class clash: ${codes.join(" and ")} on ${days.join(", ")}.`;

/** "Sat, Tue", or "" without class times. */
export const meetingDays = ({ meetings }) => [...new Set(meetings.map(({ day }) => day).filter(Boolean))].join(", ");

/** At least one class time is known. */
export const hasClassTimes = courses => timedMeetings(courses).length > 0;

/**
 * The classes of one day, first one first: [{ code, section, start, end, room, online }].
 * courses: { code: record } as in My courses; calendar: the academic calendar, or null for a normal week
 */
export function classesOn(courses, date, calendar = null) {
  const { runs, online } = dayInfo(calendar, date);
  return timedMeetings(courses).filter(({ day }) => day === runs)
    .map(({ day, room, ...item }) => ({ ...item, room: online ? "" : room, online }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

/** The class that is running or comes next: { days, date, ...class }, or null. days is 0 for today. */
export function nextClass(courses, now = new Date(), calendar = null) {
  const today = dateStamp(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (let days = 0; days <= LOOK_AHEAD; days++) {
    const date = addDays(today, days);
    const found = classesOn(courses, date, calendar).find(({ end }) => days > 0 || end > minutes);
    if (found) return { days, date, ...found };
  }
  return null;
}

/** "Online", "Room 328", or "" while the room is not known. */
export const placeLabel = ({ online, room }) => online ? "Online" : room ? roomLabel(room) : "";

/** "Today, 1:51 PM" */
export function nextClassTime(item) {
  const day = item.days === 0 ? "Today" : item.days === 1 ? "Tomorrow" : item.days < 7 ? weekdayOf(item.date) : formatDate(item.date);
  return day + ", " + formatTime(item.start);
}

/** The seven dates of the week a date is in, from Saturday to Friday. */
export function weekOf(date) {
  const saturday = addDays(date, -WEEKDAYS.indexOf(weekdayOf(date)));
  return WEEKDAYS.map((_, index) => addDays(saturday, index));
}

/** The seven days My week and its export show: a date and the six after it. */
export const sevenDays = from => WEEKDAYS.map((_, index) => addDays(from, index));

/** Courses whose weekly classes overlap: [{ codes: [a, b], days: ["Sat"] }]. */
export function classClashes(courses) {
  const meetings = timedMeetings(courses);
  const clashes = new Map();
  meetings.forEach((a, index) => {
    for (const b of meetings.slice(index + 1)) {
      if (a.code === b.code || a.day !== b.day || a.start >= b.end || b.start >= a.end) continue;
      const key = a.code + "|" + b.code;
      if (!clashes.has(key)) clashes.set(key, { codes: [a.code, b.code], days: [] });
      if (!clashes.get(key).days.includes(a.day)) clashes.get(key).days.push(a.day);
    }
  });
  return [...clashes.values()];
}

/**
 * Side by side columns for classes of one day that overlap: adds `lane` and `lanes` to each class. Classes are sorted by start.
 * Classes that touch each other, also through a third one, share the same number of lanes, so none covers another.
 */
export function withLanes(classes) {
  const groups = [];
  for (const item of classes) {
    let group = groups.at(-1);
    if (!group || item.start >= Math.max(...group.ends)) groups.push(group = { ends: [], items: [] });
    const free = group.ends.findIndex(end => end <= item.start);
    const lane = free < 0 ? group.ends.length : free;
    group.ends[lane] = item.end;
    group.items.push({ ...item, lane });
  }
  return groups.flatMap(({ ends, items }) => items.map(item => ({ ...item, lanes: ends.length })));
}
