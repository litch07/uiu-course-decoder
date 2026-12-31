// Reads courses, class times and rooms from the lines of UCAM's registration PDF (see pdf-text.js).
// Columns are found by their header words, so a moved column still works. Everything under the
// money columns is skipped without being kept.
import { courseCode } from "./catalog.js";
import { splitSection } from "./course-records.js";
import { parseTerm } from "./term.js";
import { parseTimeRange, parseWeekday } from "./time.js";

const COLUMNS = [
  ["head", /^head$/i],
  ["code", /^(?:course\s*)?(?:id|code)\b/i],
  ["title", /title|name/i],
  ["credits", /^cr/i],
  ["section", /^sec/i],
  ["day", /^day/i],
  ["time", /^time/i],
  ["room", /^room/i],
  ["money", /amount|discount|waiver|payable|fee|total|tk/i]
];
const NEEDED = ["code", "section", "day", "time", "room"];
const CODE = /^[A-Z]{2,5}\s*\d{3,4}[A-Z]?$/i;

const TOTAL = /^(?:grand\s+)?total\b/i;

const clean = text => text.replace(/\s+/g, " ").trim();

/** The header row's columns: [{ key, item }], or null when this line is not the header. */
function readHeader(line) {
  const columns = [];
  for (const item of line) {
    const key = COLUMNS.find(([, pattern]) => pattern.test(clean(item.text)))?.[0];
    if (key) columns.push({ key, item });
  }
  return NEEDED.every(key => columns.some(column => column.key === key)) ? columns : null;
}

/** How far a text is from a column: by its left edge or its middle, whichever fits better. */
const distance = (item, column) => Math.min(Math.abs(item.x - column.item.x),
  Math.abs(item.x + item.width / 2 - column.item.x - column.item.width / 2));

/** Sorts a line's text into columns: codes, days and times by how they look, the rest by the nearest header. */
function readCells(line, columns) {
  const cells = {};
  for (const item of line) {
    const text = clean(item.text);
    const nearest = columns.reduce((best, column) => distance(item, column) < distance(item, best) ? column : best).key;
    const key = CODE.test(text) ? "code" : parseTimeRange(text) ? "time" : parseWeekday(text) && nearest !== "title" ? "day" : nearest;
    if (key !== "money") cells[key] = cells[key] ? cells[key] + " " + text : text;
  }
  return cells;
}

/** { term, courses, missed } from the PDF, or null when it has no course table. missed: rows whose course, day or time was not understood */
export function parseRegistration(lines) {
  let columns = null;
  let term = "";
  let course = null;
  let meeting = null; // the class that a second line of its room belongs to
  let missed = 0;
  const courses = new Map();
  for (const line of lines) {
    const header = readHeader(line);
    if (header) { columns = header; continue; }
    if (!columns) {
      term ||= parseTerm(line.map(item => item.text).join(" "));
      continue;
    }
    if (line.some(item => TOTAL.test(clean(item.text)))) { course = meeting = null; continue; }
    const cells = readCells(line, columns);
    const time = parseTimeRange(cells.time);
    const day = parseWeekday(cells.day);
    if (cells.code && CODE.test(cells.code)) {
      const code = courseCode(cells.code);
      course = courses.get(code) ?? { code, title: "", section: "", group: "", credits: null, meetings: [] };
      courses.set(code, course);
      course.title ||= cells.title ?? "";
      course.credits ??= Number(cells.credits) || null;
      if (cells.section) Object.assign(course, splitSection(cells.section));
      meeting = null;
    } else if (cells.code && (day || time)) { // a class of a course whose code is not one
      course = meeting = null;
      missed++;
    } else if (cells.head && !cells.day) course = null; // "Semester Fee" and other money rows
    else if (course && cells.title) course.title = clean(course.title + " " + cells.title);
    if (!course) continue;

    if (day && time) {
      meeting = { day, ...time, room: cells.room ?? "" };
      course.meetings.push(meeting);
    } else if (cells.day || cells.time) { // its room is not one of the class before
      meeting = null;
      missed++;
    } else if (cells.room && meeting) meeting.room = clean(meeting.room + " " + cells.room);
  }
  return courses.size ? { term, courses: [...courses.values()], missed } : null;
}
