// What a day holds, what comes next, and the days of My week: what Today and My week share. Pure functions.
// data: { courses, exams, calendar }  courses as in My courses, exams as saved, calendar from pickCalendar
import { DAY_NAMES, dayInfo, dayNote } from "./academic-calendar.js";
import { examsOn, nextExam } from "./exam-records.js";
import { addDays, dateStamp, daysBetween, duration, formatDate, formatTime, shortDate, weekdayOf } from "./time.js";
import { classesOn, hasClassTimes, placeLabel, withoutClassTime } from "./timetable.js";
import { plural } from "./words.js";
import { closeDeadlines } from "./tomorrow.js";

/** How many days ahead to look for the next class. Exam weeks and holidays are shorter than this. */
const LOOK_AHEAD = 21;

/** What a day holds, first one first: its exams, or else its classes. Exams have `exam` set to true, and `kind`. Finished midterm exams count too. */
export function itemsOn({ courses, exams, calendar }, date) {
  const midterms = examsOn({ exams: exams.midterms ?? [] }, date).map(exam => ({ ...exam, kind: "midterm", exam: true }));
  const found = [...midterms, ...examsOn(exams, date).map(exam => ({ ...exam, kind: exams.kind, exam: true }))];
  return found.length ? found : classesOn(courses, date, calendar);
}

/**
 * The class or exam that is running or comes next: { days, date, running, ...item }, or null. days is 0 for today.
 * It goes through the days as the pages show them, so the two never disagree.
 */
export function nextItem(data, now = new Date()) {
  const today = dateStamp(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (let days = 0; days <= LOOK_AHEAD; days++) {
    const date = addDays(today, days);
    const found = itemsOn(data, date).find(({ end }) => days > 0 || end > minutes);
    if (found) return { ...found, days, date, running: days === 0 && found.start <= minutes };
  }
  const exam = nextExam(data.exams, now);
  return exam && { ...exam, running: false };
}

/** "Room 602", "Online", or why there is no room to show. */
export const placeText = item => placeLabel(item) || (item.exam && item.rooms?.length ? "Room by student ID" : "No room yet");

/** One of nextItem in words: { title: "CSE 3313 in Room 602", when: "Next class, in 2 h" }, or "Now, until 12:30 PM" while it runs. */
export function nextWords(next, now = new Date()) {
  const { date, start, end, running, exam, code } = next;
  const place = placeLabel(next);
  const days = daysBetween(dateStamp(now), date);
  const ahead = days === 0 ? "in " + duration(start - now.getHours() * 60 - now.getMinutes()) : days === 1 ? "tomorrow" : `in ${days} days`;
  return { title: !place ? code : next.online ? code + " online" : `${code} in ${place}`,
    when: running ? `Now, until ${formatTime(end)}` : `${exam ? "Next exam" : "Next class"}, ${ahead}` };
}

/**
 * What to say about courses without a class time: { title, button, view }, or null. When no course has one, as after the update from
 * version 2, UCAM fills them all in. A single one is quicker to add on its course page.
 */
export function noTime(courses) {
  const missing = withoutClassTime(courses).length;
  if (!missing) return null;
  const title = plural(missing, "course") + (missing === 1 ? " has" : " have") + " no class time";
  return hasClassTimes(courses) ? { title, button: "See my courses", view: "my-courses" } : { title, button: "Import from UCAM", view: "add-classes" };
}

/** The line under the date: a holiday, an exam week, a make-up day or that there is nothing. "" on an ordinary day with classes. */
export function dayText(data, date) {
  const info = dayInfo(data.calendar, date);
  const items = itemsOn(data, date);
  if (items[0]?.exam) return ["midterm", "final"].includes(info.kind) ? info.title : "";
  if (info.kind === "makeup") {
    return `Regular ${DAY_NAMES[info.runs]} classes${info.online ? ", online" : ""}` + (items.length ? "" : ". You have none.");
  }
  return dayNote(info) || (items.length ? "" : hasClassTimes(data.courses) ? "No classes" : "No exams");
}

/**
 * What the head of a day says in the visual grid, short because the column is narrow: as dayText while there are classes or exams, otherwise
 * only why there are none, "Christmas Day" or "Suspended". A day without classes is only tinted. The lists have the full text.
 */
export function gridText(data, date) {
  if (itemsOn(data, date).length) return dayText(data, date);
  const { kind, title } = dayInfo(data.calendar, date);
  return kind === "suspended" ? "Suspended" : ["holiday", "midterm", "final"].includes(kind) ? title : "";
}

/** How the week marks a day: "exam", "class", "off" for a holiday or an exam week, or "". */
export function dayMark(data, date) {
  const [first] = itemsOn(data, date);
  if (first) return first.exam ? "exam" : "class";
  return ["holiday", "suspended", "midterm", "final"].includes(dayInfo(data.calendar, date).kind) ? "off" : "";
}

const clashWord = (a, b) => a.exam && b.exam ? "Exam" : a.exam || b.exam ? "Time" : "Class";

/** "Class clash: MATH 2205 and CSE 3313" for each two items of a day that overlap. */
export const overlapTexts = items => items.flatMap((a, index) => items.slice(index + 1)
  .filter(b => a.code !== b.code && b.start < a.end && a.start < b.end).map(b => `${clashWord(a, b)} clash: ${a.code} and ${b.code}`));

/** A day without classes that is neither a holiday nor in an exam week. */
export const isPlainText = text => /^No (classes|exams)$/.test(text);

/** What a day holds, with `past` for what is over today, and `next` as "Now" or "Next" for the one that runs or comes next. */
export function shownItems(data, date, now = new Date(), next = nextItem(data, now)) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return itemsOn(data, date).map(item => ({
    ...item,
    past: date < dateStamp(now) || (date === dateStamp(now) && item.end <= minutes),
    next: next?.date === date && next.code === item.code && next.start === item.start ? (next.running ? "Now" : "Next") : ""
  }));
}

/**
 * The days My week lists: `from` and the days after it up to `until`, or six of them, without those that have nothing to say.
 * [{ date, title: "Today" | "Tomorrow" | "Thursday", when: "Tue, 22 Dec", text, deadlines: [text], items }]
 */
export function weekDays(data, from, now = new Date(), until = addDays(from, 6)) {
  const today = dateStamp(now);
  const next = nextItem(data, now);
  const days = [];
  const said = new Set();
  for (let date = from; date <= until; date = addDays(date, 1)) {
    const items = shownItems(data, date, now, next);
    const text = dayText(data, date);
    const deadlines = closeDeadlines(data.calendar, date, 0).map(({ title, fine }) => title + fine);
    // An exam week without the student's own exams is said once, not for each of its days.
    const isEmpty = !items.length && !deadlines.length && (isPlainText(text) || said.has(text));
    said.add(text);
    if (date !== from && isEmpty) continue;
    const ahead = daysBetween(today, date);
    const isNear = ahead === 0 || ahead === 1;
    days.push({ date, title: isNear ? ["Today", "Tomorrow"][ahead] : DAY_NAMES[weekdayOf(date)], when: isNear ? formatDate(date) : shortDate(date), text, deadlines, items });
  }
  return days;
}
