// What Today shows: the classes of the day, the next exam, and at most one line about something else. Pure functions.
// data: { courses, exams, calendar }, see day.js
import { upcomingEvents } from "./academic-calendar.js";
import { dayText, isPlainText, itemsOn, nextItem, noTime, shownItems, weekDays } from "./day.js";
import { daysLeft, nextExam } from "./exam-records.js";
import { guessTerm, termName } from "./term.js";
import { addDays, dateStamp, daysBetween, formatDate } from "./time.js";
import { closeDeadlines } from "./tomorrow.js";

/** How many days ahead a deadline, and exams without saved dates, are worth the line. */
const DEADLINE_DAYS = 6;
const EXAM_DAYS = 14;

/** "today", "tomorrow" or "on Wed, 30 Dec" */
const dayWord = (days, date) => ["today", "tomorrow"][days] ?? "on " + formatDate(date);

/**
 * The day to show: today, or once nothing is left today the next day with classes or exams.
 * { date, title: "Classes", "Exams tomorrow" or "Classes on Sat, 26 Dec", texts: what to know about today and that day, items }
 */
export function todayCard(data, now = new Date()) {
  const today = dateStamp(now);
  const next = nextItem(data, now);
  const date = next?.date ?? today;
  const items = shownItems(data, date, now, next);
  const over = date === today ? null : itemsOn(data, today)[0];
  const text = dayText(data, today);
  const texts = [over ? `No more ${over.exam ? "exams" : "classes"} today` : isPlainText(text) ? text + " today" : text, date !== today && dayText(data, date)];
  const what = !items[0]?.exam ? "Classes" : items.length === 1 ? "Exam" : "Exams";
  return { date, title: date === today ? what : `${what} ${dayWord(daysBetween(today, date), date)}`, texts: texts.filter(Boolean), items };
}

/** The rest of the day that `card` shows, without the class or exam that the strip above it says: { title: "Also today", items, none } */
export function restOfDay({ date, items }, now = new Date()) {
  const day = dayWord(daysBetween(dateStamp(now), date), date);
  return { title: "Also " + day, items: items.filter(({ next }) => !next), none: `Nothing else ${day}.` };
}

/** How many of the days ahead, and of the academic dates, Today shows beside the classes. */
const DAYS_AHEAD = 4;
const DATES_AHEAD = 5;

/** What a wide browser tab shows on Today as well: { days: some of weekDays after the day of `card`, dates: some of upcomingEvents }. */
export const aheadOf = (data, card, now = new Date()) => ({
  days: weekDays(data, addDays(card.date, 1), now).slice(0, DAYS_AHEAD),
  dates: upcomingEvents(data.calendar, dateStamp(now)).slice(0, DATES_AHEAD)
});

/** The first exam week that is not over and has none of the saved exams. */
export const openExamWeek = ({ exams, calendar }, today) => (calendar?.events ?? []).find(({ kind, from, to = from }) =>
  (kind === "midterm" || kind === "final") && to >= today && !exams.exams.some(({ date }) => from <= date && date <= to));

/** The next exam that `card` does not show already: { title, when, item } or, from the calendar, { title, when, name }. Null without one. */
export function examCard(data, card, now = new Date()) {
  const today = dateStamp(now);
  const first = nextExam(data.exams, now);
  const exam = first && card.items[0]?.exam && first.date === card.date ? data.exams.exams.find(({ date }) => date > card.date) : first;
  const far = date => daysLeft(date, today).toLowerCase();
  if (exam) return { title: "Next exam, " + far(exam.date), when: formatDate(exam.date), item: { ...exam, exam: true } };
  const week = openExamWeek(data, today);
  if (!week) return null;
  return week.from <= today ? { title: "Exam week", when: "Since " + formatDate(week.from), name: week.title }
    : { title: "Next exams, " + far(week.from), when: "From " + formatDate(week.from), name: week.title };
}

/** Classes that have a time but no room, when none has one: UCAM shows no rooms, the registration PDF does. */
function needsRooms(courses) {
  const meetings = Object.values(courses).flatMap(record => record.meetings).filter(({ start }) => start !== null);
  return meetings.length > 0 && meetings.every(({ room }) => !room);
}

/**
 * The one line above the classes, the most urgent one first, or null: { id, text, button, view, warning }. view: the page the button opens.
 * offered: the trimester of the newest list of offered courses. planned: the student has a plan.
 * closed: ids of lines the student closed. A line comes back only for something new.
 * Before the first classes are saved, nothing stands beside the card that says how to save them. Home has the line about the extension.
 */
export function todayLine({ data, term = "", offered = "", planned = false, closed = [] }, now = new Date()) {
  const today = dateStamp(now);
  const { courses, exams, calendar } = data;
  const hasCourses = Object.keys(courses).length > 0;
  const missing = noTime(courses);
  const [deadline] = closeDeadlines(calendar, today, DEADLINE_DAYS).filter(({ from, title }) => !closed.includes(`deadline ${from} ${title}`));
  const week = openExamWeek({ exams, calendar }, today);
  const lines = [
    missing && { id: `times ${term} ${missing.title}`, text: missing.title, button: missing.button, view: missing.view, warning: true },
    needsRooms(courses) && { id: "rooms " + term, text: "Your classes have no rooms yet", button: "Add rooms", view: "classes-pdf" },
    hasCourses && deadline && { id: `deadline ${deadline.from} ${deadline.title}`, text: `${deadline.title} is ${dayWord(deadline.days, deadline.from)}${deadline.fine}`,
      button: "Open calendar", view: "dates", warning: deadline.days <= 1 },
    hasCourses && week && daysBetween(today, week.from) <= EXAM_DAYS && { id: "exams " + week.from, button: "Save my exams", view: "exams",
      text: week.from <= today ? `${week.title}: your exam routine is not saved` : `${week.title} starts ${dayWord(daysBetween(today, week.from), week.from)}` },
    hasCourses && offered > guessTerm(now) && offered > term && !planned && { id: "plan " + offered, text: termName(offered) + " course offering is published", button: "Plan courses", view: "plan" }
  ];
  return lines.filter(Boolean).map(line => ({ warning: false, ...line })).find(({ id }) => !closed.includes(id)) ?? null;
}
