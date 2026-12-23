// Exams saved from UIU's exam site. Pure functions.
//
// { term, kind, savedAt, exams: [exam] }  kind is "midterm" or "final"
// exam: { code, aliases, section, title, date, start, end, room, rooms }
// room is the student's own exam room. When it could not be picked, room is "" and rooms lists every room with its ID range.
import { cleanCodes, cleanRecord, MAX_TEXT, normalizeSection, roomLabel } from "./course-records.js";
import { isTerm } from "./term.js";
import { dateStamp, daysBetween, formatDate, formatTime } from "./time.js";

export const EXAM_KINDS = Object.freeze({ midterm: "Mid-term", final: "Final" });

const MAX_EXAMS = 30;
const isDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isTime = value => Number.isInteger(value) && value >= 0 && value <= 24 * 60;
const text = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "";

function cleanExam(value) {
  const [code] = cleanCodes([value?.code]);
  if (!code || !isDate(value.date) || !isTime(value.start) || !isTime(value.end) || value.start >= value.end) return null;
  return {
    code, aliases: cleanCodes(value.aliases).slice(0, 8).filter(alias => alias !== code),
    section: normalizeSection(value.section) ?? "", title: cleanRecord(value).title,
    date: value.date, start: value.start, end: value.end, room: text(value.room),
    rooms: (Array.isArray(value.rooms) ? value.rooms : []).map(text).filter(Boolean).slice(0, 12)
  };
}

/** Stored or captured exams in date order. Missing or broken data gives an empty list. */
export function cleanExams(value) {
  const exams = (Array.isArray(value?.exams) ? value.exams : []).slice(0, MAX_EXAMS).map(cleanExam).filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start || a.code.localeCompare(b.code));
  return {
    term: isTerm(value?.term) ? value.term : "",
    kind: Object.hasOwn(EXAM_KINDS, value?.kind ?? "") ? value.kind : "midterm",
    savedAt: Number.isFinite(value?.savedAt) ? value.savedAt : 0,
    exams
  };
}

/** The last exam was before today. */
export const examsOver = ({ exams }, today = dateStamp()) => exams.length > 0 && exams.at(-1).date < today;

/** Stored exams until the day of the last one; an empty list after that. */
export function currentExams(value, today = dateStamp()) {
  const records = cleanExams(value);
  return examsOver(records, today) ? cleanExams() : records;
}

/** The exams of one day. */
export const examsOn = ({ exams }, date) => exams.filter(exam => exam.date === date);

/** The exam that is running or comes next: { days, exam: true, ...exam }, or null. days is 0 for today. */
export function nextExam({ exams }, now = new Date()) {
  const today = dateStamp(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const next = exams.find(exam => exam.date > today || (exam.date === today && exam.end > minutes));
  return next ? { days: daysBetween(today, next.date), exam: true, ...next } : null;
}

/** Exams by date: [{ date, exams }]. */
export const examDays = records => [...new Set(records.exams.map(exam => exam.date))].map(date => ({ date, exams: examsOn(records, date) }));

/** "Exam room 403", so it is never taken for a class room. */
export const examRoomLabel = room => "Exam " + roomLabel(room).replace(/^./, letter => letter.toLowerCase());

/** "Wed, 9 Dec, 2:30 PM · Exam room 309" */
export const examLabel = ({ date, start, room, rooms }) => [formatDate(date) + ", " + formatTime(start),
  room ? examRoomLabel(room) : rooms.length ? "Exam room by student ID" : ""].filter(Boolean).join(" · ");

/** The saved exam of a course, also when the page uses another of its codes. */
export const examOf = ({ exams }, code) => exams.find(exam => exam.code === code || exam.aliases.includes(code)) ?? null;

/** "Mid-term" or "Final" */
export const examKindName = ({ kind }) => EXAM_KINDS[kind];

/** "Today", "Tomorrow", "in 3 days", or "Done" for a day that has passed. */
export function daysLeft(date, today = dateStamp()) {
  const days = daysBetween(today, date);
  return days < 0 ? "Done" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`;
}
