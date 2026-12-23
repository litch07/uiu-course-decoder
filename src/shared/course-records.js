// My courses: this trimester's courses with their section, class times and rooms. Pure functions.
//
// { term, sources, importedAt, order: [code], courses: { code: record } }
// record:  { title, section, group, credits, faculty, note, meetings }  title is only shown for courses not in the catalog
// meeting: { day, start, end, room }  day is "" and the times are null while they are not known
import { courseCode, isCourseCode, uniqueCodes } from "./catalog.js";
import { isTerm } from "./term.js";
import { formatTimeRange, WEEKDAYS } from "./time.js";

export const MAX_TEXT = 60;
const MAX_TITLE = 120;

const plainObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const text = (value, max = MAX_TEXT) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** " b2 " -> "B2". Sections look like "A", "B2", "AA123" or "12345"; "" means not set and null means invalid. */
export function normalizeSection(value) {
  const section = typeof value === "string" ? value.trim().toUpperCase() : "";
  return !section || /^(?:[A-Z]{1,2}[0-9]{0,3}|[0-9]{1,5})$/.test(section) ? section : null;
}

/** "262-070-J" -> { section: "J", group: "262-070" }. Project courses use such numbers; others have a section only. */
export function splitSection(value) {
  const match = String(value ?? "").trim().match(/^(\d{2,3}-\d{1,4})-([A-Z]{1,2}\d{0,3})$/i);
  return match ? { section: match[2].toUpperCase(), group: match[1] } : { section: normalizeSection(value) ?? "", group: "" };
}

/** The brackets a page prints after a code: "(E)", or "(262-070-J)" for project courses. */
export const SECTION_SUFFIX = /^\s*\((?:\d{2,3}-\d{1,4}-)?[A-Z0-9]{1,5}\)/i;

/** "(B2)" -> "B2", "(262-070-J)" -> "J". Undefined when the brackets hold something else, such as "(Lab)". */
export const sectionFromSuffix = suffix => splitSection(String(suffix ?? "").match(/^\s*\((.*)\)\s*$/)?.[1]).section || undefined;

/** The saved section, or "" for the "X" that the registration PDF prints for every project course. */
export const realSection = record => record?.section === "X" && !record.group && !record.meetings.length ? "" : record?.section ?? "";

function cleanMeeting(value) {
  const { day, start, end, room } = plainObject(value);
  const timed = Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= 24 * 60;
  return {
    day: WEEKDAYS.includes(day) ? day : "",
    start: timed ? start : null,
    end: timed ? end : null,
    room: text(room)
  };
}

const byTime = (a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day) || a.start - b.start;

/** A course record with every field present and its meetings in week order. Values that make no sense are dropped. */
export function cleanRecord(value) {
  const record = plainObject(value);
  return {
    title: text(record.title, MAX_TITLE),
    section: normalizeSection(record.section) ?? "",
    group: text(record.group),
    credits: Number.isFinite(record.credits) && record.credits > 0 ? record.credits : null,
    faculty: text(record.faculty),
    note: text(record.note),
    meetings: (Array.isArray(record.meetings) ? record.meetings : []).map(cleanMeeting)
      .filter(meeting => meeting.day || meeting.start !== null || meeting.room).sort(byTime)
  };
}

/** A stored list of course codes, such as the plan for the next trimester. */
export const cleanCodes = value => uniqueCodes(value).filter(isCourseCode);

/** The stored My courses value, cleaned. Missing or broken data gives an empty list. */
export function cleanRecords(value) {
  const stored = plainObject(value);
  const courses = plainObject(stored.courses);
  const order = cleanCodes(stored.order);
  return {
    term: isTerm(stored.term) ? stored.term : "",
    sources: (Array.isArray(stored.sources) ? stored.sources : []).filter(source => typeof source === "string"),
    importedAt: Number.isFinite(stored.importedAt) ? stored.importedAt : 0,
    order,
    courses: Object.fromEntries(order.map(code => [code, cleanRecord(courses[code])]))
  };
}

/**
 * Adds courses at their `index`, or first when none is given.
 * A course that is already in the list keeps its place and details.
 */
export function addRecords(records, entries) {
  const order = [...records.order];
  const courses = { ...records.courses };
  for (const { code: raw, record, index = 0 } of entries) {
    const code = courseCode(raw);
    if (Object.hasOwn(courses, code)) continue;
    order.splice(index, 0, code);
    courses[code] = cleanRecord(record);
  }
  return { ...records, order, courses };
}

/** Removes courses. `removed` can be passed back to addRecords to undo it. */
export function removeRecords(records, codes) {
  const targets = new Set(uniqueCodes(codes));
  const removed = records.order.map((code, index) => ({ code, index, record: records.courses[code] }))
    .filter(entry => targets.has(entry.code));
  const order = records.order.filter(code => !targets.has(code));
  return {
    records: { ...records, order, courses: Object.fromEntries(order.map(code => [code, records.courses[code]])) },
    removed
  };
}

/** Class times with the days that share them: [{ days, start, end, room }]. */
export function meetingGroups(record) {
  const groups = new Map();
  for (const { day, start, end, room } of record?.meetings || []) {
    const key = [start, end, room].join("|");
    if (!groups.has(key)) groups.set(key, { days: [], start, end, room });
    if (day) groups.get(key).days.push(day);
  }
  return [...groups.values()];
}

/** The different rooms a course meets in. */
export const recordRooms = record => [...new Set((record?.meetings || []).map(meeting => meeting.room).filter(Boolean))];

/** "604" -> "Room 604". Names such as "Lab 2" stay as they are. */
export const roomLabel = room => /^(?:room|lab)\b/i.test(room) ? room : "Room " + room;

/** One line for each class time: "Sat, Tue · 1:51 – 3:10 PM · Room 328". */
export const meetingLines = record => meetingGroups(record).map(({ days, start, end, room }) =>
  [days.join(", "), start !== null && formatTimeRange(start, end), room && roomLabel(room)].filter(Boolean).join(" · "));

/** "Section A · Room 604", or "" when neither is known. */
export function recordLabel(record) {
  const rooms = recordRooms(record).map(roomLabel);
  return [record?.section && "Section " + record.section, ...rooms].filter(Boolean).join(" · ");
}
