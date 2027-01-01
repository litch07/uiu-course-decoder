// A class routine from UCAM or the registration PDF, and how it joins My courses. Pure functions.
//
// routine: { term, courses: [{ code, title, section, group, credits, meetings }], missed }  missed: rows with a course or a time that were not understood
import { courseCode, isCourseCode } from "./catalog.js";
import { cleanRecord, cleanRecords, recordRooms, splitSection } from "./course-records.js";
import { isTerm, parseTerm } from "./term.js";
import { parseTime, parseWeekday } from "./time.js";

export const IMPORT_SOURCES = ["ucam", "pdf", "paste"];

const TIME = String.raw`\d{1,2}:\d{2}[:\s]*[AP]\.?M\.?`;
const RANGE = String.raw`(${TIME})\s*[-–—]\s*(${TIME})`;
const DAY = String.raw`\b(?:Sat(?:urday)?|Sun(?:day)?|Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:rs(?:day)?)?|Fri(?:day)?)\b`;
const CODE = String.raw`\b(?!(?:Fall|AM|PM|Room|Lab)\b)([A-Z]{2,5}\s?\d{3,4}[A-Z]?)`;
const SECTION = String.raw`\d{2,3}-\d{1,4}-[A-Z]{1,2}|[A-Z]{1,2}\d{0,3}|\d{1,3}`;
/** What can follow a room in the PDF's text: money, the next class or a fee row. */
const AFTER_ROOM = String.raw`-?\d{1,3}(?:,\d{3})+|${DAY}|(?:Tuition|Trimester|Semester|Late|Grand|Total)\b`;

/** Something that is meant as a time, also when it is written in another way. */
const TIME_LIKE = /(?<![\d:])(?:\d{1,2}:\d{2}|\d{1,4}(?=\s*[AP]\.?M\b))/gi;

/**
 * How many rows of a pasted text name a course that was not read, or a class time that was not.
 * read: where the class times that were understood begin and end, [[start, end]]
 */
function unreadRows(text, courses, read) {
  const codes = new Set(courses.map(({ code }) => code));
  let from = 0;
  return text.split("\n").filter(line => {
    const start = from;
    from += line.length + 1;
    if ([...line.matchAll(new RegExp(CODE, "gi"))].some(([, code]) => !codes.has(courseCode(code)))) return true;
    const isRow = new RegExp(`${CODE}|${DAY}|[-–—]`, "i").test(line);
    return isRow && [...line.matchAll(TIME_LIKE)].some(({ index }) => !read.some(([first, last]) => start + index >= first && start + index < last));
  }).length;
}

/** Collects courses by code, so a code that appears again adds its class times. */
function collector() {
  const courses = new Map();
  return {
    add(rawCode, section, details = {}) {
      const code = courseCode(rawCode);
      if (!courses.has(code)) courses.set(code, { code, title: "", credits: null, meetings: [], ...splitSection(section), ...details });
      return courses.get(code);
    },
    list: () => [...courses.values()]
  };
}

function addMeeting(course, day, start, end, room = "") {
  const times = { start: parseTime(start), end: parseTime(end) };
  if (!day || times.start === null || times.end === null || times.start >= times.end) return false;
  if (!course.meetings.some(meeting => meeting.day === day && meeting.start === times.start)) course.meetings.push({ day, ...times, room });
  return true;
}

/** UCAM's class schedule: a day, then "CSE 1111 (A)" and its time on every row. Line breaks and tabs do not matter. */
function parseSchedule(text) {
  const { add, list } = collector();
  const read = [];
  let day = "";
  let course = null;
  const tokens = new RegExp(`${CODE}\\s*\\(\\s*(${SECTION})\\s*\\)|${RANGE}|(${DAY})|${CODE}`, "gi");
  for (const { 0: match, 1: code, 2: section, 3: start, 4: end, 5: weekday, index } of text.matchAll(tokens)) {
    if (weekday) { day = parseWeekday(weekday); course = null; }
    else if (code) course = add(code, section);
    else if (!start) course = null; // a course without its section: its time is not one of the course before
    else if (course && addMeeting(course, day, start, end)) read.push([index, index + match.length]);
  }
  return { courses: list(), read };
}

/** Text copied out of the registration PDF: code, title, credits, section, then day, time and room for each class. */
function parsePdfText(text) {
  const { add, list } = collector();
  const read = [];
  const rows = [...text.matchAll(new RegExp(`${CODE}\\s+(\\S.*?)\\s+(\\d{1,2}\\.\\d{1,2})\\s+(${SECTION})(?=\\s|$)`, "gis"))];
  rows.forEach((row, index) => {
    const [match, code, title, credits, section] = row;
    const course = add(code, section, { title: title.replace(/\s+/g, " "), credits: Number(credits) || null });
    const from = row.index + match.length;
    const classes = text.slice(from, rows[index + 1]?.index);
    const pattern = new RegExp(`(${DAY})\\s+${RANGE}(?:\\s+(?=\\S)(?!${AFTER_ROOM})([^\\r\\n]+?)(?=\\s+(?:${AFTER_ROOM})|[ \\t]*(?:[\\r\\n]|$)))?`, "gi");
    for (const { 0: found, 1: weekday, 2: start, 3: end, 4: place, index: at } of classes.matchAll(pattern)) {
      if (addMeeting(course, parseWeekday(weekday), start, end, place)) read.push([from + at, from + at + found.length]);
    }
  });
  return { courses: list(), read };
}

/** The routine in pasted or captured text, or null when no course was found. `titles` maps codes to course titles. */
export function parseRoutine(text, { term = "", titles = {} } = {}) {
  const value = String(text ?? "").slice(0, 100_000);
  let { courses, read } = parseSchedule(value);
  if (!courses.length) ({ courses, read } = parsePdfText(value));
  if (!courses.length) return null;
  for (const course of courses) course.title ||= titles[course.code] ?? "";
  return { term: parseTerm(term) || parseTerm(value), courses, missed: unreadRows(value, courses, read) };
}

/**
 * How many rows of a captured schedule name a course or a time that the routine does not have, so a row that UCAM writes in
 * another way is noticed. text: from readSchedule, one row on each line
 */
export function missedRows(text, routine) {
  const times = new Set(routine.courses.flatMap(({ code, meetings }) => meetings.map(({ day, start }) => [code, day, start].join())));
  let day = "";
  return text.split("\n").filter(line => {
    const code = line.match(new RegExp(CODE, "i"))?.[1];
    const range = line.match(new RegExp(RANGE, "i"));
    if (!code && !range) { day = parseWeekday(line.match(new RegExp(DAY, "i"))?.[0]) || day; return false; }
    // Projects stand above the first day and have no time.
    if (code && !range && !day) return !routine.courses.some(course => course.code === courseCode(code));
    return !code || !range || !times.has([courseCode(code), day, parseTime(range[1])].join());
  }).length;
}

/** A routine from a message, with only usable values. */
export function cleanRoutine(value) {
  const courses = (Array.isArray(value?.courses) ? value.courses : []).filter(course => isCourseCode(course?.code))
    .map(course => {
      const { title, section, group, credits, meetings } = cleanRecord(course);
      return { code: courseCode(course.code), title, section, group, credits, meetings };
    });
  return { term: isTerm(value?.term) ? value.term : "", courses };
}

const sameClass = (a, b) => a.day === b.day && a.start === b.start;
/** A room saved without a day or a time, as in version 2, belongs to every class that what is known fits. */
const openFor = (saved, meeting) => (!saved.day || saved.start === null) &&
  (!saved.day || saved.day === meeting.day) && (saved.start === null || saved.start === meeting.start);

/** The room saved for a class. One that moved to another day or time gets none, because a wrong room is worse than no room. */
function knownRoom({ meetings }, meeting) {
  const exact = meetings.find(item => sameClass(item, meeting))?.room;
  if (exact) return exact;
  const open = recordRooms({ meetings: meetings.filter(item => openFor(item, meeting)) });
  return open.length === 1 ? open[0] : "";
}

/** The saved rooms that are not kept while a moved class has no room yet, so the student knows what to look up again. */
function lostRooms(before, after) {
  if (!after.meetings.some(meeting => !meeting.room && !before.meetings.some(item => !item.room && sameClass(item, meeting)))) return [];
  const kept = item => after.meetings.some(meeting => meeting.room === item.room && (openFor(item, meeting) || sameClass(item, meeting)));
  return recordRooms({ meetings: before.meetings.filter(item => !kept(item)) });
}

/** Joins one imported course with the saved record. What the student typed stays unless the section changed. */
function mergeCourse(saved, course) {
  if (!saved) return cleanRecord(course);
  // The registration PDF prints "X" for project courses; UCAM's page has their real group and section.
  const placeholder = saved.group && !course.group && !course.meetings.length;
  const section = placeholder ? saved.section : course.section || saved.section;
  const moved = saved.section && section !== saved.section && !(course.group && !saved.group && !saved.meetings.length);
  const kept = moved ? cleanRecord() : saved;
  return cleanRecord({
    title: course.title || saved.title,
    section,
    group: course.group || kept.group,
    credits: course.credits ?? saved.credits,
    faculty: kept.faculty,
    note: kept.note,
    meetings: course.meetings.length ? course.meetings.map(item => ({ ...item, room: item.room || knownRoom(kept, item) })) : kept.meetings
  });
}

const times = record => record.meetings.map(({ day, start, end }) => [day, start, end].join()).join();
const rooms = record => record.meetings.map(meeting => meeting.room).join("|");

/** What differs between two records, in the words of the review: ["Section A to B", "class times", "rooms"]. */
function differences(before, after) {
  const list = [];
  if (before.section !== after.section) list.push(before.section ? `Section ${before.section} to ${after.section}` : `Section ${after.section}`);
  if (before.group !== after.group) list.push("group");
  if (times(before) !== times(after)) list.push("class times");
  else if (rooms(before) !== rooms(after)) list.push("rooms");
  if (before.credits !== null && before.credits !== after.credits) list.push("credits");
  return list;
}

/**
 * Joins a routine with My courses. The same term is updated course by course; another term replaces the list.
 * Returns the new records and what happened to each course:
 * courses [{ code, record, status: "new" | "changed" | "same", changes, lostRooms }], missing codes and `replaces` (the old term).
 */
export function mergeRoutine(stored, routine, { source, removeMissing = false, now = 0 }) {
  const records = cleanRecords(stored);
  const replaces = records.term && routine.term && records.term !== routine.term ? records.term : "";
  const base = replaces ? cleanRecords() : records;
  const courses = routine.courses.map(course => {
    const saved = base.courses[course.code];
    const record = { ...mergeCourse(saved, course), ...(source && { source }) };
    const changes = saved ? differences(saved, record) : [];
    return { code: course.code, record, status: !saved ? "new" : changes.length ? "changed" : "same", changes,
      lostRooms: saved ? lostRooms(saved, record) : [] };
  });
  const incoming = new Map(courses.map(course => [course.code, course.record]));
  const missing = records.order.filter(code => !incoming.has(code));
  const kept = base.order.filter(code => incoming.has(code) || !removeMissing);
  const order = [...kept, ...[...incoming.keys()].filter(code => !kept.includes(code))];
  return {
    records: {
      term: routine.term || base.term,
      sources: [...new Set([...base.sources, source])],
      importedAt: now,
      order,
      courses: Object.fromEntries(order.map(code => [code, incoming.get(code) ?? base.courses[code]]))
    },
    courses, missing, replaces
  };
}
