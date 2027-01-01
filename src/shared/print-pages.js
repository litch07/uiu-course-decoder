// What stands on the pages to print: one week, the class routine, the exams and the academic calendar. Pure functions.
import { eventRow, fullDate } from "./academic-calendar.js";
import { roomLabel } from "./course-records.js";
import { dayText, gridText, isPlainText, itemsOn, overlapTexts } from "./day.js";
import { examPage, overlaps } from "./exam-page.js";
import { EXAM_KINDS, examDays } from "./exam-records.js";
import { routineGroups, slotText } from "./plan.js";
import { addDays, formatDate, formatTime, formatTimeRange, longDate, shortDate, WEEKDAYS, weekdayOf } from "./time.js";
import { classClashes, clashText, sevenDays, withLanes, withoutClassTime } from "./timetable.js";
import { closeDeadlines } from "./tomorrow.js";

/** "13 Feb to 19 Feb 2027", with both years around New Year, or "13 Feb 2027" for a single day. */
export const dateRange = (from, to) => (from === to ? "" : (from.slice(0, 4) === to.slice(0, 4) ? shortDate(from) : fullDate(from)) + " to ") + fullDate(to);

export const weekRange = from => dateRange(from, addDays(from, 6));

/**
 * A day and the six after it: [{ date, head, notes: [text], isPlain, more: [text], items }]. A Friday without anything is left out,
 * unless the week begins with it. head: what the visual grid says, see gridText.
 * notes: the holiday, exam week or make-up day. isPlain: they only say that there is nothing. more: the deadlines and clashes.
 */
export const weekPage = (data, from) => sevenDays(from).map(day => {
  const items = itemsOn(data, day);
  const text = dayText(data, day);
  const more = [...closeDeadlines(data.calendar, day, 0).map(({ title, fine }) => title + fine), ...overlapTexts(items)];
  return { date: day, head: gridText(data, day), notes: [text].filter(Boolean), isPlain: isPlainText(text), more, items };
}).filter(({ date: day, items, isPlain, more }) => weekdayOf(day) !== "Fri" || day === from || items.length || more.length || !isPlain);

/** What stands below the visual grid: why there are no classes, once for days in a row, and the deadlines and clashes of each day. */
export function weekNotes(days) {
  const off = [];
  for (const { date, notes: [text], isPlain, items } of days) {
    if (items.length || !text || isPlain) continue;
    const last = off.at(-1);
    if (last?.text === text && addDays(last.to, 1) === date) last.to = date;
    else off.push({ from: date, to: date, text });
  }
  return [...off.map(({ from, to, text }) => `${formatDate(from)}${to === from ? "" : " to " + formatDate(to)}: ${text}.`),
    ...days.filter(({ more }) => more.length).map(({ date, more }) => `${formatDate(date)}: ${more.map(text => text.replace(/\.$/, "")).join("; ")}.`)];
}

/** The exam days of a set side by side on a visual grid, see examSets and gridPage. Only days with an exam have a column. */
export const examGrid = ({ days }) => ({
  ...gridPage(days.map(({ date, items }) => ({ title: formatDate(date), items }))),
  notes: days.flatMap(({ date, clashes, items }) => [...clashes.map(text => `${formatDate(date)}: ${text}.`),
    ...items.filter(({ room, rooms }) => !room && rooms.length).map(({ code, rooms }) => `${code}: find your room by your student ID: ${rooms.join(", ")}.`)])
});

/** All class times of the routine, the earliest first. */
const allMeetings = courses => Object.entries(courses).flatMap(([code, { section, meetings }]) => meetings
  .filter(({ day, start }) => day && start !== null).map(({ day, start, end, room }) => ({ code, section, day, start, end, place: room ? roomLabel(room) : "" })))
  .sort((a, b) => a.start - b.start || a.end - b.end);

const routineDays = meetings => WEEKDAYS.filter((day, index) => index < 5 || meetings.some(meeting => meeting.day === day));

/** The class routine as a visual grid: a column for each day with classes, or null without class times. The clashes and the codes without a time as in routinePage. */
export function routineGrid(courses) {
  const meetings = allMeetings(courses);
  if (!meetings.length) return null;
  return { ...gridPage(routineDays(meetings).map(day => ({ day, items: meetings.filter(meeting => meeting.day === day) }))),
    notes: classClashes(courses).map(clashText), without: withoutClassTime(courses) };
}

/** The hours of a week without any class or exam. */
const USUAL_DAY = { start: 510, end: 990 };

/**
 * Where everything goes on a visual grid, in percent of its height or of the width of a column, so the page decides how high an hour is:
 * { minutes, hours: [{ label, top }], columns: [{ ...column, items: [{ ...item, top, height, left, width }] }] }.
 * It runs from the full hour before the first item to the one after the last. Items at the same time share the width.
 */
export function gridPage(columns) {
  const items = columns.flatMap(column => column.items);
  if (!items.length) items.push(USUAL_DAY);
  const from = Math.floor(Math.min(...items.map(({ start }) => start)) / 60) * 60;
  const minutes = Math.ceil(Math.max(...items.map(({ end }) => end)) / 60) * 60 - from;
  const percent = count => count / minutes * 100;
  return {
    minutes,
    hours: Array.from({ length: minutes / 60 + 1 }, (_, index) => ({ label: formatTime(from + index * 60).replace(":00", ""), top: percent(index * 60) })),
    columns: columns.map(column => ({ ...column, items: withLanes(column.items).map(({ lane, lanes, ...item }) =>
      ({ ...item, top: percent(item.start - from), height: percent(item.end - item.start), left: lane / lanes * 100, width: 100 / lanes })) }))
  };
}

/** The class routine as a day-by-day list, or null without class times. */
export function routinePage(courses) {
  const meetings = allMeetings(courses);
  if (!meetings.length) return null;
  const days = routineDays(meetings).map(day => ({
    day, rows: meetings.filter(item => item.day === day).map(({ code, section, place, start, end }) =>
      ({ code, section, place, time: formatTimeRange(start, end) }))
  }));
  return { days, notes: classClashes(courses).map(clashText), without: withoutClassTime(courses) };
}

/** What a group of tentative exams says in place of a day. */
const NO_DAY = { "In-Class": "No central exam", "": "Not listed" };

/**
 * The exams to print, by kind: { active, sets: { midterm, final, exam, tentative } }. A set without exams is null. Takes what examPage takes.
 * active: the kind on top in My exams, or one that has exams when nothing stands there. exam: saved exams of which the site did not say the kind.
 * saved exams: { term, savedAt, count, dates, days: [{ date, clashes, items }], missing }. savedAt is 0 for midterm exams kept from an earlier save.
 * tentative: { term, count, about, groups: [{ title, clashes, items: [{ code, name, slot }] }] }
 */
export function examSets(input, now = new Date()) {
  const { saved, codes, catalog, term = "" } = input;
  const { main, tentative } = examPage(input, now);
  const savedSet = (exams, savedAt = 0, missing = "") => exams.length ? {
    term: saved.term, savedAt, missing, count: exams.length, dates: dateRange(exams[0].date, exams.at(-1).date),
    days: examDays({ exams }).map(({ date, exams: items }) => ({ date, clashes: overlaps(items), items: items.map(item => ({ ...item, exam: true })) }))
  } : null;
  const groups = routineGroups(codes, catalog).map(({ day, courses }) => ({
    title: NO_DAY[day] ?? day, clashes: tentative.warnings.filter(warning => warning.kind === "danger" && warning.day === day).map(({ text }) => text),
    items: courses.map(({ code, name, examSlot }) => ({ code, name, slot: day in NO_DAY ? "" : slotText(examSlot) }))
  }));
  const kind = saved.exams.length ? saved.kind || "exam" : "";
  const ofKind = name => name === kind ? savedSet(saved.exams, saved.savedAt, main?.missing) : null;
  const sets = {
    midterm: ofKind("midterm") ?? savedSet(saved.midterms ?? []), final: ofKind("final"), exam: ofKind("exam"),
    tentative: groups.length ? { term, count: codes.length, about: tentative.about, groups } : null
  };
  return { active: main ? kind : ["tentative", "final", "exam", "midterm"].find(name => sets[name]) ?? "tentative", sets };
}

/** "Midterm exam routine", "Final exam routine", "Tentative exam routine" or "Exam routine" */
export const examSheetTitle = kind => [EXAM_KINDS[kind] ?? (kind === "tentative" && "Tentative"), "exam routine"].filter(Boolean).join(" ").replace(/^e/, "E");

/** The days of an event for two narrow columns: ["16 Dec", "Wed"], ["5 – 12 Dec", "Sat – Sat"] or ["25 Jan – 1 Feb", "Mon – Mon"]. */
export function eventDays({ from, to }) {
  if (!to) return [shortDate(from), weekdayOf(from)];
  const start = from.slice(0, 7) === to.slice(0, 7) ? shortDate(from).split(" ")[0] : shortDate(from);
  return [`${start} – ${shortDate(to)}`, `${weekdayOf(from)} – ${weekdayOf(to)}`];
}

/** All dates of a trimester by month: [{ month: "February 2027", events: [{ dates, weekdays, title, tag, tone, note }] }]. */
export function calendarPage(calendar) {
  const months = new Map();
  for (const event of calendar?.events ?? []) {
    const month = longDate(event.from).replace(/^\d+ /, "") + " " + event.from.slice(0, 4);
    const { title, tag, tone } = eventRow(event);
    const [dates, weekdays] = eventDays(event);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push({ dates, weekdays, title, tag, tone, note: [event.note, event.tentative && "The date may change."].filter(Boolean).join(" ") });
  }
  return [...months].map(([month, events]) => ({ month, events }));
}
