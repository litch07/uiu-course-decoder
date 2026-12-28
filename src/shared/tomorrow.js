// What a student should know this evening: tomorrow's classes or exams, and dates that are close. Pure functions.
import { dayInfo, dayNote } from "./academic-calendar.js";
import { roomLabel } from "./course-records.js";
import { examsOn } from "./exam-records.js";
import { addDays, dateStamp, daysBetween, formatDate, formatTime } from "./time.js";
import { classesOn, hasClassTimes, placeLabel } from "./timetable.js";

/** Deadlines and exam weeks this many days ahead are named every day. Exam weeks also 7 and 15 days ahead. */
const CLOSE = 3;
const EXAM_WEEK_DAYS = [7, 15];
const QUIET = ["free", "before", "midterm", "final"];

const dayName = (date, days) => days === 0 ? "today" : days === 1 ? "tomorrow" : formatDate(date);

function classLines(courses, calendar, date, nameOf) {
  const info = dayInfo(calendar, date);
  if (info.kind === "after") return [];
  const classes = classesOn(courses, date, calendar);
  if (!classes.length) return [{ kind: info.kind || "free", text: dayNote(info) || "No classes" }];
  const [first] = classes;
  const place = placeLabel(first);
  return [
    ...(info.kind ? [{ kind: info.kind, text: dayNote(info) }] : []),
    { kind: "classes", text: `${classes.length === 1 ? "1 class at" : classes.length + " classes, first at"} ${formatTime(first.start)}: ${[nameOf(first.code) || first.code, place].filter(Boolean).join(", ")}` }
  ];
}

const examLine = ({ code, title, start, room }, nameOf) => ({ kind: "exam",
  text: `Exam: ${[nameOf(code) || title || code, formatTime(start), room ? roomLabel(room) : "find your room by student ID"].join(", ")}` });

/** Exam weeks that start soon. Without saved exams the student is told to check the rooms. */
const examWeekLines = (calendar, exams, today) => (calendar?.events ?? []).filter(({ kind }) => kind === "midterm" || kind === "final")
  .map(({ from, title }) => ({ from, title, days: daysBetween(today, from) }))
  .filter(({ days }) => (days > 0 && days <= CLOSE) || EXAM_WEEK_DAYS.includes(days))
  .map(({ from, title, days }) => ({ kind: "exam-week",
    text: `${title}: starts ${dayName(from, days)}${days > CLOSE ? `, in ${days} days` : exams.length ? "" : ". Check your rooms"}` }));

/** The fine for missing a payment date, from the note of the calendar: ", then a fine of Tk 500" */
function fineAfter({ note = "" }) {
  const amount = note.match(/fine of Tk\.?\s*([\d,]+)/i)?.[1];
  return amount ? ", then a fine of Tk " + amount : "";
}

/** The deadlines of today and the next days, three unless given: [{ title, from, days, fine }]. */
export const closeDeadlines = (calendar, today, within = CLOSE) => (calendar?.events ?? []).filter(({ kind }) => kind === "deadline")
  .map(event => ({ title: event.title.replace(/\.$/, ""), from: event.from, days: daysBetween(today, event.from), fine: fineAfter(event) }))
  .filter(({ days }) => days >= 0 && days <= within);

const deadlineLines = (calendar, today) => closeDeadlines(calendar, today)
  .map(({ title, from, days, fine }) => ({ kind: "deadline", text: `${title}: ${dayName(from, days)}${fine}` }));

/**
 * { date, lines: [{ kind, text }], quiet }, or null when there is nothing to say.
 * quiet: nothing but an ordinary day without classes, also in exam weeks, which is not worth a notification
 * courses and exams as in My courses and saved exams; nameOf(code) -> course name or ""
 */
export function tomorrowBrief({ courses, exams, calendar, nameOf }, today = dateStamp()) {
  const date = addDays(today, 1);
  const weeks = examWeekLines(calendar, exams.exams, today);
  const examsNext = examsOn(exams, date);
  const day = examsNext.length ? examsNext.map(exam => examLine(exam, nameOf))
    : hasClassTimes(courses) ? classLines(courses, calendar, date, nameOf) : [];
  // "Mid-Term Exam: starts tomorrow" already says why there are no classes.
  const starts = weeks.some(({ text }) => text.includes("starts tomorrow"));
  const lines = [...day.filter(({ kind }) => !(starts && (kind === "midterm" || kind === "final"))), ...weeks, ...deadlineLines(calendar, today)];
  return lines.length ? { date, lines, quiet: lines.every(({ kind }) => QUIET.includes(kind)) } : null;
}

/* ---------- Evening reminder ---------- */

export const DEFAULT_REMINDER_TIME = 20 * 60;

/** The stored reminder: { on, time, shownOn }. time is minutes after midnight, shownOn the date of the last one. */
export function cleanReminder(value) {
  const { on, time, shownOn } = value && typeof value === "object" ? value : {};
  return {
    on: on === true,
    time: Number.isInteger(time) && time >= 0 && time < 24 * 60 ? time : DEFAULT_REMINDER_TIME,
    shownOn: typeof shownOn === "string" ? shownOn : ""
  };
}

const minutesOf = now => now.getHours() * 60 + now.getMinutes();

/** Today's reminder time has come and it was not shown yet. A reminder missed yesterday is left out. */
export const reminderDue = ({ on, time, shownOn }, now = new Date()) => on && minutesOf(now) >= time && shownOn !== dateStamp(now);

/** When to look again, as a timestamp. */
export function nextReminder({ time }, now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, time);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next.getTime();
}

/** The reminder after the student changed it. Turning it on after its time starts tomorrow. */
export const changedReminder = (reminder, now = new Date()) =>
  ({ ...reminder, shownOn: minutesOf(now) >= reminder.time ? dateStamp(now) : "" });
