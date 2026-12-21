// My courses: this trimester's courses with their section, class times and rooms. Pure functions.
//
// { term, sources, importedAt, order: [code], courses: { code: record } }
// record:  { section, group, credits, faculty, note, meetings }
// meeting: { day, start, end, room }  day is "" and the times are null while they are not known
import { courseCode, isCourseCode, uniqueCodes } from "./catalog.js";
import { isTerm } from "./term.js";
import { WEEKDAYS } from "./time.js";

export const MAX_TEXT = 60;

const plainObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const text = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "";

/** " b2 " -> "B2". Sections look like "A", "B2", "AA123" or "12345"; "" means not set and null means invalid. */
export function normalizeSection(value) {
  const section = typeof value === "string" ? value.trim().toUpperCase() : "";
  return !section || /^(?:[A-Z]{1,2}[0-9]{0,3}|[0-9]{1,5})$/.test(section) ? section : null;
}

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

/** A course record with every field present. Values that make no sense are dropped. */
export function cleanRecord(value) {
  const record = plainObject(value);
  return {
    section: normalizeSection(record.section) ?? "",
    group: text(record.group),
    credits: Number.isFinite(record.credits) && record.credits > 0 ? record.credits : null,
    faculty: text(record.faculty),
    note: text(record.note),
    meetings: (Array.isArray(record.meetings) ? record.meetings : []).map(cleanMeeting)
      .filter(meeting => meeting.day || meeting.start !== null || meeting.room)
  };
}

/** The stored My courses value, cleaned. Missing or broken data gives an empty list. */
export function cleanRecords(value) {
  const stored = plainObject(value);
  const courses = plainObject(stored.courses);
  const order = uniqueCodes(stored.order).filter(isCourseCode);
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

/** The different rooms a course meets in. */
export const recordRooms = record => [...new Set((record?.meetings || []).map(meeting => meeting.room).filter(Boolean))];

/** "Section A · Room 604", or "" when neither is known. */
export function recordLabel(record) {
  const rooms = recordRooms(record).map(room => /^(?:room|lab)\b/i.test(room) ? room : "Room " + room);
  return [record?.section && "Section " + record.section, ...rooms].filter(Boolean).join(" · ");
}
