// The numbers at the top of Today, My week and My exams in a wide browser tab, and UIU's next weeks as a calendar. Pure functions.
// data: { courses, exams, calendar }, see day.js. A number is { value, text, warning }.
import { datesAhead, DAY_NAMES, dayInfo, isFullCalendar } from "./academic-calendar.js";
import { normalizeCourse } from "./catalog.js";
import { dayText, itemsOn, nextItem, nextWords } from "./day.js";
import { examDays, nextExam } from "./exam-records.js";
import { sameDayExams } from "./plan.js";
import { addDays, dateStamp, daysBetween, duration, formatDate, formatTime } from "./time.js";
import { hasClassTimes, weekOf } from "./timetable.js";
import { openExamWeek } from "./today.js";
import { closeDeadlines } from "./tomorrow.js";
import { plural } from "./words.js";

export const daysUntil = days => ["Today", "Tomorrow"][days] ?? days + " days";

const countOf = items => items[0].exam ? plural(items.length, "exam") : plural(items.length, "class", "classes");

/** The next exam week of the calendar without saved exams. */
function examWeekFigure(data, today) {
  const week = openExamWeek(data, today);
  if (!week) return null;
  const days = daysBetween(today, week.from);
  return days > 0 ? { value: daysUntil(days), text: `${days > 1 ? "to" : "starts"} the ${week.title}` } : { value: "Now", text: week.title };
}

/** The next exam, from the saved ones or else from the calendar. An exam that comes next of all is said elsewhere already. */
export function examFigure(data, now = new Date()) {
  const today = dateStamp(now);
  const top = nextItem(data, now);
  const saved = top?.exam ? data.exams.exams.find(({ date, start }) => date > top.date || (date === top.date && start > top.start)) : nextExam(data.exams, now);
  if (!saved) return top?.exam ? null : examWeekFigure(data, today);
  const days = daysBetween(today, saved.date);
  return { value: daysUntil(days), text: `${days > 1 ? "to" : "is"} your next exam, ${saved.code}` };
}

const DEADLINE_AHEAD = 14;

/** The next deadline, when it is near enough to be worth a number. */
export function deadlineFigure(calendar, now = new Date()) {
  const [deadline] = closeDeadlines(calendar, dateStamp(now), DEADLINE_AHEAD);
  return deadline ? { value: deadline.days > 1 ? "In " + daysUntil(deadline.days) : daysUntil(deadline.days), text: deadline.title + deadline.fine, warning: deadline.days <= 1 } : null;
}

/** Before any classes are saved: what UIU's calendar says to everyone. */
export function calendarFigures(data, now = new Date()) {
  const today = dateStamp(now);
  const off = datesAhead(data.calendar, today).find(({ kind }) => kind === "holiday" || kind === "suspended");
  return [
    deadlineFigure(data.calendar, now),
    off && { value: off.from <= today ? "Today" : formatDate(off.from), text: "no classes" + (off.kind === "holiday" ? ": " + off.title.replace(/^Holiday:\s*/i, "") : "") },
    examWeekFigure(data, today)
  ].filter(Boolean);
}

/** Today: the next class and its room, what is left of the day, and the next exam. */
export function todayFigures(data, now = new Date()) {
  const today = dateStamp(now);
  const items = itemsOn(data, today);
  const left = items.filter(({ end }) => end > now.getHours() * 60 + now.getMinutes());
  const next = nextItem(data, now);
  const { title, when } = next ? nextWords(next, now) : {};
  const text = dayText(data, today);
  return [
    next && { value: title, text: when[0].toLowerCase() + when.slice(1) },
    left.length ? { value: countOf(left), text: `${left.length < items.length ? "left today" : "today"}, until ${formatTime(Math.max(...left.map(({ end }) => end)))}` }
      : hasClassTimes(data.courses) && { value: "Nothing", text: items.length ? "left today" : "today" + (text.startsWith("No classes: ") ? text.replace("No classes", "") : "") },
    examFigure(data, now)
  ].filter(Boolean);
}

/** What a day of the calendar is called when it is not a normal one: "Christmas Day" or "Saturday's classes, online". */
const specialDay = ({ kind, title, runs, online }) => kind === "makeup" ? `${DAY_NAMES[runs]}'s classes${online ? ", online" : ""}`
  : kind === "suspended" ? "No classes" : ["holiday", "midterm", "final"].includes(kind) ? title : "";

const SPECIAL_SHOWN = 2;

/** My week: how much there is in the week of `date`, and its days that are not normal ones. */
export function weekFigures(data, date) {
  const dates = weekOf(date);
  const days = dates.map(day => itemsOn(data, day)).filter(items => items.length);
  const figure = exam => {
    const own = days.filter(([first]) => !!first.exam === exam);
    const items = own.flat();
    return items.length > 0 && { value: countOf(items), text: `on ${plural(own.length, "day")}, ${duration(items.reduce((sum, { start, end }) => sum + end - start, 0))}` };
  };
  const special = Map.groupBy(dates.filter(day => specialDay(dayInfo(data.calendar, day))), day => specialDay(dayInfo(data.calendar, day)));
  const [exams, classes] = [figure(true), figure(false)];
  return [
    exams, classes, !exams && !classes && hasClassTimes(data.courses) && { value: "No classes", text: "in this week" },
    ...[...special].slice(0, SPECIAL_SHOWN).map(([text, own]) => ({ value: own.length > 1 ? plural(own.length, "day") : formatDate(own[0]), text }))
  ].filter(Boolean);
}

/** My exams: the first one still to come, how many there are, and days with more than one. codes: the courses without a saved exam */
export function examFigures(data, codes, catalog, now = new Date()) {
  const today = dateStamp(now);
  const first = nextExam(data.exams, now);
  if (first) {
    const days = examDays(data.exams).filter(({ date }) => date >= today);
    const full = days.filter(({ exams }) => exams.length > 1);
    const ahead = daysBetween(today, first.date);
    return [
      { value: daysUntil(ahead), text: `${ahead > 1 ? "to" : "is"} your next exam, ${first.code}` },
      { value: plural(days.flatMap(({ exams }) => exams).length, "exam"), text: "on " + plural(days.length, "day") },
      full.length && { warning: true, ...(full.length > 1 ? { value: plural(full.length, "day"), text: "with more than one exam" } : { value: plural(full[0].exams.length, "exam"), text: "on " + formatDate(full[0].date) }) },
      days.length > 1 && { value: formatDate(days.at(-1).date), text: "your last exam" }
    ].filter(Boolean);
  }
  const [same] = sameDayExams(codes, catalog);
  const usual = codes.filter(code => !["", "In-Class"].includes(normalizeCourse(catalog[code]).examDay ?? "")).length;
  return [examWeekFigure(data, today), usual > 0 && { value: plural(usual, "course"), text: "with a usual exam day" }, same && { value: plural(same.count, "exam"), text: "usually on " + same.day, warning: true }].filter(Boolean);
}

const WEEKS_AHEAD = 6;

/**
 * UIU's next weeks, from the Saturday of this week to the last date of the calendar: [[{ date, text, kind, today, past }]].
 * kind: "off", "exam", "makeup", "date" or "". Empty without UIU's calendar.
 */
export function weeksAhead(calendar, now = new Date()) {
  if (!isFullCalendar(calendar)) return [];
  const today = dateStamp(now);
  const events = datesAhead(calendar, weekOf(today)[0]);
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
