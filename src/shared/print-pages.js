// What stands on the pages to print: one week, the class routine and the academic calendar. Pure functions.
import { eventDates, eventRow, fullDate } from "./academic-calendar.js";
import { roomLabel } from "./course-records.js";
import { dayText, isPlainText, itemsOn, overlapTexts } from "./day.js";
import { addDays, formatTime, formatTimeRange, longDate, shortDate, WEEKDAYS, weekdayOf } from "./time.js";
import { classClashes, clashText, weekOf, withLanes, withoutClassTime } from "./timetable.js";
import { closeDeadlines } from "./tomorrow.js";

/** "13 Feb to 19 Feb 2027", or with both years around New Year. */
export function weekRange(date) {
  const from = weekOf(date)[0];
  const to = addDays(from, 6);
  return (from.slice(0, 4) === to.slice(0, 4) ? shortDate(from) : fullDate(from)) + " to " + fullDate(to);
}

/**
 * The week a date is in, from Saturday: [{ date, notes: [text], isPlain, more: [text], items }]. A Friday without anything is left out.
 * notes: the holiday, exam week or make-up day. isPlain: they only say that there is nothing. more: the deadlines and clashes.
 */
export const weekPage = (data, date) => weekOf(date).map(day => {
  const items = itemsOn(data, day);
  const text = dayText(data, day);
  const more = [...closeDeadlines(data.calendar, day, 0).map(({ title, fine }) => title + fine), ...overlapTexts(items)];
  return { date: day, notes: [text].filter(Boolean), isPlain: isPlainText(text), more, items };
}).filter(({ date: day, items, isPlain, more }) => weekdayOf(day) !== "Fri" || items.length || more.length || !isPlain);

/** All class times of the routine, the earliest first. */
const allMeetings = courses => Object.entries(courses).flatMap(([code, { section, meetings }]) => meetings
  .filter(({ day, start }) => day && start !== null).map(({ day, start, end, room }) => ({ code, section, day, start, end, place: room ? roomLabel(room) : "" })))
  .sort((a, b) => a.start - b.start || a.end - b.end);

const usedDays = meetings => WEEKDAYS.filter(day => meetings.some(meeting => meeting.day === day));

/** The class routine as a visual grid: a column for each day with classes, or null without class times. The clashes and the codes without a time as in routinePage. */
export function routineGrid(courses) {
  const meetings = allMeetings(courses);
  if (!meetings.length) return null;
  return { ...gridPage(usedDays(meetings).map(day => ({ day, items: meetings.filter(meeting => meeting.day === day) }))),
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

/**
 * The class routine as a table, or null without class times: { days: ["Sat"], rows: [{ time, cells: [[{ code, section, place }]] }], notes, without }.
 * A row holds the classes with the same times, with a cell for each day. without: the codes that have no class time.
 */
export function routinePage(courses) {
  const meetings = allMeetings(courses);
  if (!meetings.length) return null;
  const days = usedDays(meetings);
  const rows = new Map();
  for (const meeting of meetings) {
    const time = formatTimeRange(meeting.start, meeting.end);
    if (!rows.has(time)) rows.set(time, days.map(() => []));
    const { code, section, place } = meeting;
    rows.get(time)[days.indexOf(meeting.day)].push({ code, section, place });
  }
  return { days, rows: [...rows].map(([time, cells]) => ({ time, cells })), notes: classClashes(courses).map(clashText), without: withoutClassTime(courses) };
}

/** All dates of a trimester by month: [{ month: "February 2027", events: [{ dates, title, tag, note }] }], without the days teachers hand in grades. */
export function calendarPage(calendar) {
  const months = new Map();
  for (const event of calendar?.events ?? []) {
    if (event.kind === "grades") continue;
    const month = longDate(event.from).replace(/^\d+ /, "") + " " + event.from.slice(0, 4);
    const { title, tag } = eventRow(event);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push({ dates: eventDates(event), title, tag, note: [event.note, event.tentative && "The date may change."].filter(Boolean).join(" ") });
  }
  return [...months].map(([month, events]) => ({ month, events }));
}
