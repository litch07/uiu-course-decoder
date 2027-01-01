// UIU's next weeks as a calendar, which My week shows before any classes are saved. Pure functions.
import { upcomingEvents, DAY_NAMES, dayInfo, isFullCalendar } from "./academic-calendar.js";
import { addDays, dateStamp } from "./time.js";
import { weekOf } from "./timetable.js";

/** What a day of the calendar is called when it is not a normal one: "Christmas Day" or "Saturday's classes, online". */
const specialDay = ({ kind, title, runs, online }) => kind === "makeup" ? `${DAY_NAMES[runs]}'s classes${online ? ", online" : ""}`
  : kind === "suspended" ? "No classes" : ["holiday", "midterm", "final"].includes(kind) ? title : "";

const WEEKS_AHEAD = 6;

/**
 * UIU's next weeks, from the Saturday of this week to the last date of the calendar: [[{ date, text, kind, today, past }]].
 * kind: "off", "exam", "makeup", "date" or "". Empty without UIU's calendar.
 */
export function weeksAhead(calendar, now = new Date()) {
  if (!isFullCalendar(calendar)) return [];
  const today = dateStamp(now);
  const events = upcomingEvents(calendar, weekOf(today)[0]);
  const end = events.reduce((last, { from, to = from }) => to > last ? to : last, "");
  const weeks = Array.from({ length: WEEKS_AHEAD }, (_, index) => weekOf(addDays(today, index * 7))).filter(([first]) => first <= end);
  return weeks.map(dates => dates.map(date => {
    const info = dayInfo(calendar, date);
    const text = specialDay(info);
    const event = !text && events.find(({ from }) => from === date);
    return { date, text: text || event?.title || "", today: date === today, past: date < today,
      kind: !text ? event ? "date" : "" : info.kind === "makeup" ? "makeup" : ["midterm", "final"].includes(info.kind) ? "exam" : "off" };
  }));
}
